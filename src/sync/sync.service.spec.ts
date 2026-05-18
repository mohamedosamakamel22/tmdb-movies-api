import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Genre } from '../genres/entities/genre.entity';
import { GenresService } from '../genres/genres.service';
import { Movie } from '../movies/entities/movie.entity';
import { MoviesService } from '../movies/movies.service';
import { SyncService } from './sync.service';
import { TmdbService } from './tmdb.service';

const mockTmdbGenres = [{ id: 28, name: 'Action' }, { id: 12, name: 'Adventure' }];
const mockTmdbMovies = [
  {
    id: 1001,
    title: 'Movie 1',
    original_title: 'Movie 1',
    overview: 'Overview',
    poster_path: '/p.jpg',
    backdrop_path: '/b.jpg',
    release_date: '2023-01-01',
    vote_average: 7.5,
    vote_count: 500,
    popularity: 100,
    adult: false,
    original_language: 'en',
    genre_ids: [28],
  },
];

describe('SyncService', () => {
  let service: SyncService;
  let tmdbService: jest.Mocked<TmdbService>;
  let genresService: jest.Mocked<GenresService>;
  let configService: jest.Mocked<ConfigService>;

  const mockEntityManager = {
    createQueryBuilder: jest.fn().mockReturnValue({
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orUpdate: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({}),
      relation: jest.fn().mockReturnThis(),
      of: jest.fn().mockReturnThis(),
      addAndRemove: jest.fn().mockResolvedValue(undefined),
    }),
    find: jest.fn().mockResolvedValue([{ id: 'movie-id', tmdbId: 1001 }]),
  };

  const mockDataSource = {
    transaction: jest.fn().mockImplementation((fn) => fn(mockEntityManager)),
  };

  const createModule = async (syncOnStartup = false) => {
    const configGetMock = jest.fn((key: string) => {
      const map: Record<string, any> = {
        'sync.onStartup': syncOnStartup,
        'sync.pages': 1,
      };
      return map[key];
    });

    return Test.createTestingModule({
      providers: [
        SyncService,
        {
          provide: TmdbService,
          useValue: {
            getGenres: jest.fn().mockResolvedValue(mockTmdbGenres),
            getPopularMovies: jest.fn().mockResolvedValue({ results: mockTmdbMovies }),
            getTopRatedMovies: jest.fn().mockResolvedValue({ results: mockTmdbMovies }),
            getNowPlayingMovies: jest.fn().mockResolvedValue({ results: mockTmdbMovies }),
            getUpcomingMovies: jest.fn().mockResolvedValue({ results: mockTmdbMovies }),
          },
        },
        {
          provide: MoviesService,
          useValue: { upsertMovies: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: GenresService,
          useValue: { upsertMany: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: ConfigService,
          useValue: { get: configGetMock },
        },
        { provide: DataSource, useValue: mockDataSource },
        {
          provide: getRepositoryToken(Movie),
          useValue: { find: jest.fn().mockResolvedValue([]) },
        },
        {
          provide: getRepositoryToken(Genre),
          useValue: { find: jest.fn().mockResolvedValue([{ id: 28, name: 'Action' }]) },
        },
      ],
    }).compile();
  };

  beforeEach(async () => {
    const module: TestingModule = await createModule();
    service = module.get<SyncService>(SyncService);
    tmdbService = module.get(TmdbService);
    genresService = module.get(GenresService);
    configService = module.get(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('onApplicationBootstrap', () => {
    it('should NOT trigger sync when SYNC_ON_STARTUP is false', async () => {
      const syncAllSpy = jest.spyOn(service, 'syncAll').mockResolvedValue({ genres: 0, movies: 0 });
      await service.onApplicationBootstrap();
      // syncAll may be called via setTimeout — just ensure no immediate call
      expect(syncAllSpy).not.toHaveBeenCalled();
    });

    it('should schedule sync when SYNC_ON_STARTUP is true', async () => {
      jest.useFakeTimers();
      const module = await createModule(true);
      const svc = module.get<SyncService>(SyncService);
      const syncAllSpy = jest.spyOn(svc, 'syncAll').mockResolvedValue({ genres: 0, movies: 0 });

      await svc.onApplicationBootstrap();
      jest.runAllTimers();

      expect(syncAllSpy).toHaveBeenCalled();
      jest.useRealTimers();
    });
  });

  describe('scheduledSync', () => {
    it('should call syncAll', async () => {
      const syncAllSpy = jest.spyOn(service, 'syncAll').mockResolvedValue({ genres: 19, movies: 500 });
      await service.scheduledSync();
      expect(syncAllSpy).toHaveBeenCalled();
    });
  });

  describe('syncGenres', () => {
    it('should fetch genres from TMDB and upsert them', async () => {
      const count = await service.syncGenres();
      expect(tmdbService.getGenres).toHaveBeenCalled();
      expect(genresService.upsertMany).toHaveBeenCalledWith(mockTmdbGenres);
      expect(count).toBe(2);
    });
  });

  describe('syncMovies', () => {
    it('should fetch movies from all TMDB endpoints and persist them', async () => {
      const count = await service.syncMovies();
      expect(tmdbService.getPopularMovies).toHaveBeenCalled();
      expect(tmdbService.getTopRatedMovies).toHaveBeenCalled();
      expect(tmdbService.getNowPlayingMovies).toHaveBeenCalled();
      expect(tmdbService.getUpcomingMovies).toHaveBeenCalled();
      expect(typeof count).toBe('number');
      expect(count).toBeGreaterThanOrEqual(0);
    });

    it('should handle TMDB endpoint failures gracefully', async () => {
      tmdbService.getPopularMovies.mockRejectedValueOnce(new Error('TMDB timeout'));
      await expect(service.syncMovies()).resolves.toBeDefined();
    });
  });

  describe('syncAll', () => {
    it('should sync genres and movies and return counts', async () => {
      const result = await service.syncAll();
      expect(result.genres).toBe(2);
      expect(typeof result.movies).toBe('number');
    });

    it('should skip if already syncing', async () => {
      (service as any).isSyncing = true;
      const result = await service.syncAll();
      expect(result).toEqual({ genres: 0, movies: 0 });
      (service as any).isSyncing = false;
    });

    it('should reset isSyncing flag even when sync throws', async () => {
      jest.spyOn(service, 'syncGenres').mockRejectedValueOnce(new Error('Sync failed'));
      await expect(service.syncAll()).rejects.toThrow('Sync failed');
      expect((service as any).isSyncing).toBe(false);
    });
  });
});
