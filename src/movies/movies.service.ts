import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Cache } from 'cache-manager';
import { Repository } from 'typeorm';
import { PaginatedResponseDto } from '../common/pagination/paginated-response.dto';
import { User } from '../users/entities/user.entity';
import { FilterMoviesDto, MovieSortField } from './dto/filter-movies.dto';
import { MovieResponseDto } from './dto/movie-response.dto';
import { RateMovieDto } from './dto/rate-movie.dto';
import { WatchlistDto } from './dto/watchlist.dto';
import { Movie } from './entities/movie.entity';
import { Rating } from './entities/rating.entity';
import { Watchlist } from './entities/watchlist.entity';

@Injectable()
export class MoviesService {
  private readonly imageBaseUrl: string;

  constructor(
    @InjectRepository(Movie) private readonly movieRepository: Repository<Movie>,
    @InjectRepository(Rating) private readonly ratingRepository: Repository<Rating>,
    @InjectRepository(Watchlist) private readonly watchlistRepository: Repository<Watchlist>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly configService: ConfigService,
  ) {
    this.imageBaseUrl = this.configService.get<string>('tmdb.imageBaseUrl');
  }

  // ── Read ──────────────────────────────────────────────────────────────────

  async findAll(filter: FilterMoviesDto, userId?: string): Promise<PaginatedResponseDto<any>> {
    const cacheKey = this.buildCacheKey(filter, userId);
    const cached = await this.cacheManager.get<PaginatedResponseDto<any>>(cacheKey);
    if (cached) return cached;

    const { page = 1, limit = 20, search, genreId, language, year, adult, sortBy, sortOrder } = filter;
    const skip = (page - 1) * limit;

    const qb = this.movieRepository
      .createQueryBuilder('movie')
      .leftJoinAndSelect('movie.genres', 'genre');

    if (search) {
      qb.andWhere('(movie.title ILIKE :search OR movie.overview ILIKE :search)', {
        search: `%${search}%`,
      });
    }
    if (genreId) qb.andWhere('genre.id = :genreId', { genreId });
    if (language) qb.andWhere('movie."originalLanguage" = :language', { language });
    if (year) qb.andWhere('EXTRACT(YEAR FROM CAST(movie."releaseDate" AS date)) = :year', { year });
    if (adult === false) qb.andWhere('movie.adult = false');

    const ratingSort = sortBy === MovieSortField.AVERAGE_RATING || sortBy === MovieSortField.RATINGS_COUNT;
    qb.orderBy(
      `movie.${sortBy || 'popularity'}`,
      sortOrder || 'DESC',
      ratingSort ? 'NULLS LAST' : undefined,
    );

    const [movies, total] = await qb.skip(skip).take(limit).getManyAndCount();

    if (!movies.length) {
      return PaginatedResponseDto.create([], total, page, limit);
    }

    const movieIds = movies.map((m) => m.id);
    let userRatingMap = new Map<string, number>();
    let userWatchlistMap = new Map<string, Watchlist>();

    if (userId) {
      const [userRatings, userWatchlistItems] = await Promise.all([
        this.ratingRepository.find({ where: movieIds.map((id) => ({ userId, movieId: id })) }),
        this.watchlistRepository.find({ where: movieIds.map((id) => ({ userId, movieId: id })) }),
      ]);
      userRatingMap = new Map(userRatings.map((r) => [r.movieId, parseFloat(r.rating as any)]));
      userWatchlistMap = new Map(userWatchlistItems.map((w) => [w.movieId, w]));
    }

    const data = movies.map((movie) => MovieResponseDto.from(movie, userRatingMap, userWatchlistMap, this.imageBaseUrl));
    const result = PaginatedResponseDto.create(data, total, page, limit);

    await this.cacheManager.set(cacheKey, result, 300);
    return result;
  }

  async findOne(id: string, userId?: string): Promise<any> {
    const cacheKey = `movie:${id}:user:${userId || 'anonymous'}`;
    const cached = await this.cacheManager.get(cacheKey);
    if (cached) return cached;

    const movie = await this.movieRepository
      .createQueryBuilder('movie')
      .leftJoinAndSelect('movie.genres', 'genre')
      .where('movie.id = :id OR CAST(movie."tmdbId" AS text) = :rawId', { id, rawId: id })
      .getOne();

    if (!movie) throw new NotFoundException('Movie not found');

    const [userRating, watchlistItem] = await Promise.all([
      userId ? this.ratingRepository.findOne({ where: { userId, movieId: movie.id } }) : null,
      userId ? this.watchlistRepository.findOne({ where: { userId, movieId: movie.id } }) : null,
    ]);

    const userRatingMap = userRating ? new Map([[movie.id, parseFloat(userRating.rating as any)]]) : new Map();
    const userWatchlistMap = watchlistItem ? new Map([[movie.id, watchlistItem]]) : new Map();

    const result = MovieResponseDto.from(movie, userRatingMap, userWatchlistMap, this.imageBaseUrl);
    await this.cacheManager.set(cacheKey, result, 600);
    return result;
  }

  // ── Rating ────────────────────────────────────────────────────────────────

  async rateMovie(movieId: string, user: User, dto: RateMovieDto): Promise<any> {
    const movie = await this.movieRepository.findOne({ where: { id: movieId } });
    if (!movie) throw new NotFoundException('Movie not found');

    const existing = await this.ratingRepository.findOne({ where: { userId: user.id, movieId } });

    if (existing) {
      existing.rating = dto.rating;
      await this.ratingRepository.save(existing);
    } else {
      await this.ratingRepository.save(
        this.ratingRepository.create({ userId: user.id, movieId, rating: dto.rating }),
      );
    }

    // Refresh stored stats on the movie row — O(ratings) but only at write time
    await this.refreshMovieRatingStats(movieId);
    await this.invalidateMovieCache(movieId);
    return this.findOne(movieId, user.id);
  }

  async removeRating(movieId: string, user: User): Promise<{ message: string }> {
    const movie = await this.movieRepository.findOne({ where: { id: movieId } });
    if (!movie) throw new NotFoundException('Movie not found');

    const rating = await this.ratingRepository.findOne({ where: { userId: user.id, movieId } });
    if (!rating) throw new NotFoundException('You have not rated this movie');

    await this.ratingRepository.remove(rating);
    await this.refreshMovieRatingStats(movieId);
    await this.invalidateMovieCache(movieId);
    return { message: 'Rating removed successfully' };
  }

  // ── Watchlist ─────────────────────────────────────────────────────────────

  async addToWatchlist(movieId: string, user: User, dto: WatchlistDto): Promise<Watchlist> {
    const movie = await this.movieRepository.findOne({ where: { id: movieId } });
    if (!movie) throw new NotFoundException('Movie not found');

    const existing = await this.watchlistRepository.findOne({ where: { userId: user.id, movieId } });

    if (existing) {
      existing.isFavorite = dto.isFavorite ?? existing.isFavorite;
      const saved = await this.watchlistRepository.save(existing);
      await this.invalidateMovieCache(movieId);
      return saved;
    }

    const saved = await this.watchlistRepository.save(
      this.watchlistRepository.create({ userId: user.id, movieId, isFavorite: dto.isFavorite ?? false }),
    );
    await this.invalidateMovieCache(movieId);
    return saved;
  }

  async removeFromWatchlist(movieId: string, user: User): Promise<{ message: string }> {
    const item = await this.watchlistRepository.findOne({ where: { userId: user.id, movieId } });
    if (!item) throw new NotFoundException('Movie not in your watchlist');

    await this.watchlistRepository.remove(item);
    await this.invalidateMovieCache(movieId);
    return { message: 'Removed from watchlist' };
  }

  async getUserWatchlist(user: User, page = 1, limit = 20): Promise<PaginatedResponseDto<any>> {
    const skip = (page - 1) * limit;

    const [items, total] = await this.watchlistRepository.findAndCount({
      where: { userId: user.id },
      relations: ['movie', 'movie.genres'],
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    if (!items.length) return PaginatedResponseDto.create([], 0, page, limit);

    const movieIds = items.map((i) => i.movieId);
    const userRatings = await this.ratingRepository.find({
      where: movieIds.map((id) => ({ userId: user.id, movieId: id })),
    });
    const userRatingMap = new Map(userRatings.map((r) => [r.movieId, parseFloat(r.rating as any)]));
    const userWatchlistMap = new Map(items.map((w) => [w.movieId, w]));

    // averageRating and ratingsCount are stored on the movie row — no extra query needed
    const data = items.map((item) => MovieResponseDto.from(item.movie, userRatingMap, userWatchlistMap, this.imageBaseUrl));
    return PaginatedResponseDto.create(data, total, page, limit);
  }

  // ── Sync helpers ──────────────────────────────────────────────────────────

  async upsertMovies(moviesData: Partial<Movie>[]): Promise<void> {
    const chunks = this.chunkArray(moviesData, 50);
    for (const chunk of chunks) {
      await this.movieRepository
        .createQueryBuilder()
        .insert()
        .into(Movie)
        .values(chunk)
        .orUpdate(
          ['title', 'originalTitle', 'overview', 'posterPath', 'backdropPath', 'releaseDate',
           'tmdbVoteAverage', 'tmdbVoteCount', 'popularity', 'adult', 'originalLanguage',
           'status', 'runtime', 'budget', 'revenue', 'tagline', 'homepage', 'imdbId'],
          ['tmdbId'],
        )
        .execute();
    }
  }

  async findByTmdbIds(tmdbIds: number[]): Promise<Movie[]> {
    if (!tmdbIds.length) return [];
    return this.movieRepository
      .createQueryBuilder('movie')
      .leftJoinAndSelect('movie.genres', 'genre')
      .where('movie."tmdbId" IN (:...tmdbIds)', { tmdbIds })
      .getMany();
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  /**
   * Recomputes and persists averageRating + ratingsCount directly on the movie row.
   * Called only on rating writes — reads never touch the ratings table for aggregation.
   */
  private async refreshMovieRatingStats(movieId: string): Promise<void> {
    await this.movieRepository.query(
      `UPDATE movies
       SET "averageRating" = (SELECT ROUND(AVG(rating)::numeric, 2) FROM ratings WHERE "movieId" = $1),
           "ratingsCount"  = (SELECT COUNT(*)::int             FROM ratings WHERE "movieId" = $1)
       WHERE id = $1`,
      [movieId],
    );
  }

  private buildCacheKey(filter: FilterMoviesDto, userId?: string): string {
    const parts = Object.entries(filter)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${v}`)
      .join('|');
    return `movies:list:${parts}:user:${userId || 'anonymous'}`;
  }

  private async invalidateMovieCache(movieId: string): Promise<void> {
    const keys = await this.cacheManager.store.keys?.();
    if (keys) {
      const toDelete = keys.filter(
        (k: string) => k.includes('movies:list') || k.includes(`movie:${movieId}`),
      );
      await Promise.all(toDelete.map((k: string) => this.cacheManager.del(k)));
    }
  }

  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) chunks.push(array.slice(i, i + size));
    return chunks;
  }
}
