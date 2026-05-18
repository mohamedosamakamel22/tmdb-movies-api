import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Genre } from '../genres/entities/genre.entity';
import { GenresService } from '../genres/genres.service';
import { Movie } from '../movies/entities/movie.entity';
import { MoviesService } from '../movies/movies.service';
import { TmdbService } from './tmdb.service';

@Injectable()
export class SyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SyncService.name);
  private isSyncing = false;

  constructor(
    private readonly tmdbService: TmdbService,
    private readonly moviesService: MoviesService,
    private readonly genresService: GenresService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    @InjectRepository(Movie) private readonly movieRepository: Repository<Movie>,
    @InjectRepository(Genre) private readonly genreRepository: Repository<Genre>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const shouldSync = this.configService.get<boolean>('sync.onStartup');
    if (shouldSync) {
      setTimeout(() => this.syncAll(), 3000);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async scheduledSync(): Promise<void> {
    this.logger.log('Starting scheduled TMDB sync...');
    await this.syncAll();
  }

  async syncAll(): Promise<{ genres: number; movies: number }> {
    if (this.isSyncing) {
      this.logger.warn('Sync already in progress, skipping...');
      return { genres: 0, movies: 0 };
    }

    this.isSyncing = true;
    const startTime = Date.now();

    try {
      this.logger.log('Starting full TMDB sync...');

      const genreCount = await this.syncGenres();
      const movieCount = await this.syncMovies();

      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      this.logger.log(`Sync completed in ${duration}s: ${genreCount} genres, ${movieCount} movies`);

      return { genres: genreCount, movies: movieCount };
    } catch (error) {
      this.logger.error('Sync failed', error.stack);
      throw error;
    } finally {
      this.isSyncing = false;
    }
  }

  async syncGenres(): Promise<number> {
    this.logger.log('Syncing genres...');
    const genres = await this.tmdbService.getGenres();
    await this.genresService.upsertMany(genres);
    this.logger.log(`Synced ${genres.length} genres`);
    return genres.length;
  }

  async syncMovies(): Promise<number> {
    const pages = this.configService.get<number>('sync.pages') || 10;
    this.logger.log(`Syncing movies (${pages} pages each for popular, top-rated, now-playing)...`);

    const allTmdbMovies = new Map<number, any>();

    // Fetch from all endpoints in parallel per page batch
    const fetchPage = async (endpoint: 'popular' | 'topRated' | 'nowPlaying' | 'upcoming', page: number) => {
      try {
        let data;
        switch (endpoint) {
          case 'popular': data = await this.tmdbService.getPopularMovies(page); break;
          case 'topRated': data = await this.tmdbService.getTopRatedMovies(page); break;
          case 'nowPlaying': data = await this.tmdbService.getNowPlayingMovies(page); break;
          case 'upcoming': data = await this.tmdbService.getUpcomingMovies(page); break;
        }
        return data?.results || [];
      } catch (err) {
        this.logger.warn(`Failed to fetch ${endpoint} page ${page}: ${err.message}`);
        return [];
      }
    };

    const endpoints: Array<'popular' | 'topRated' | 'nowPlaying' | 'upcoming'> = [
      'popular', 'topRated', 'nowPlaying', 'upcoming',
    ];

    for (let page = 1; page <= pages; page++) {
      const pageResults = await Promise.all(
        endpoints.map((endpoint) => fetchPage(endpoint, page)),
      );
      pageResults.flat().forEach((movie) => allTmdbMovies.set(movie.id, movie));

      // Small delay to be respectful of TMDB rate limits
      if (page < pages) await this.sleep(250);
    }

    this.logger.log(`Fetched ${allTmdbMovies.size} unique movies from TMDB, processing...`);

    const genres = await this.genreRepository.find();
    const genreMap = new Map(genres.map((g) => [g.id, g]));

    const movieBatches = this.chunkArray(Array.from(allTmdbMovies.values()), 100);
    let totalUpserted = 0;

    for (const batch of movieBatches) {
      await this.dataSource.transaction(async (manager) => {
        const movieData = batch.map((m) => ({
          tmdbId: m.id,
          title: m.title,
          originalTitle: m.original_title,
          overview: m.overview,
          posterPath: m.poster_path,
          backdropPath: m.backdrop_path,
          releaseDate: m.release_date || null,
          tmdbVoteAverage: m.vote_average,
          tmdbVoteCount: m.vote_count,
          popularity: m.popularity,
          adult: m.adult,
          originalLanguage: m.original_language,
        }));

        await manager
          .createQueryBuilder()
          .insert()
          .into(Movie)
          .values(movieData)
          .orUpdate(
            ['title', 'originalTitle', 'overview', 'posterPath', 'backdropPath',
             'releaseDate', 'tmdbVoteAverage', 'tmdbVoteCount', 'popularity', 'adult', 'originalLanguage'],
            ['tmdbId'],
          )
          .execute();

        // Sync genre relationships
        const tmdbIds = batch.map((m) => m.id);
        const savedMovies = await manager.find(Movie, {
          where: tmdbIds.map((id) => ({ tmdbId: id })),
        });
        const tmdbIdToMovie = new Map(savedMovies.map((m) => [m.tmdbId, m]));

        for (const tmdbMovie of batch) {
          const movie = tmdbIdToMovie.get(tmdbMovie.id);
          if (!movie || !tmdbMovie.genre_ids?.length) continue;

          const movieGenres = tmdbMovie.genre_ids
            .map((id: number) => genreMap.get(id))
            .filter(Boolean);

          if (movieGenres.length) {
            await manager
              .createQueryBuilder()
              .relation(Movie, 'genres')
              .of(movie.id)
              .addAndRemove(movieGenres, movieGenres);
          }
        }
      });

      totalUpserted += batch.length;
      this.logger.debug(`Processed ${totalUpserted}/${allTmdbMovies.size} movies`);
    }

    return totalUpserted;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}
