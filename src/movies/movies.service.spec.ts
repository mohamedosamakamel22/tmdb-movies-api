import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { FilterMoviesDto, MovieSortField, SortOrder } from './dto/filter-movies.dto';
import { Movie } from './entities/movie.entity';
import { Rating } from './entities/rating.entity';
import { Watchlist } from './entities/watchlist.entity';
import { MoviesService } from './movies.service';

const mockMovie: Movie = {
  id: 'movie-uuid-1',
  tmdbId: 12345,
  title: 'Test Movie',
  originalTitle: 'Test Movie',
  overview: 'A test movie',
  posterPath: '/poster.jpg',
  backdropPath: '/backdrop.jpg',
  releaseDate: '2023-01-01',
  tmdbVoteAverage: 7.5,
  tmdbVoteCount: 1000,
  popularity: 100,
  averageRating: 8.5,   // stored column — no subquery needed
  ratingsCount: 12,     // stored column
  adult: false,
  originalLanguage: 'en',
  status: 'Released',
  runtime: 120,
  budget: 0,
  revenue: 0,
  tagline: '',
  homepage: '',
  imdbId: '',
  genres: [{ id: 28, name: 'Action', movies: [] }],
  ratings: [],
  watchlistEntries: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUser: User = {
  id: 'user-uuid-1',
  email: 'test@test.com',
  username: 'testuser',
  password: 'hashed',
  ratings: [],
  watchlist: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockWatchlistItem: Watchlist = {
  id: 'wl-1',
  userId: mockUser.id,
  movieId: mockMovie.id,
  isFavorite: true,
  user: mockUser,
  movie: mockMovie,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const createMockQB = (overrides: any = {}) => ({
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  getManyAndCount: jest.fn().mockResolvedValue([[mockMovie], 1]),
  getMany: jest.fn().mockResolvedValue([mockMovie]),
  getOne: jest.fn().mockResolvedValue(mockMovie),
  getRawOne: jest.fn().mockResolvedValue({ avg: '7.50', count: '5' }),
  getRawMany: jest.fn().mockResolvedValue([]),
  insert: jest.fn().mockReturnThis(),
  into: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  orUpdate: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({}),
  ...overrides,
});

describe('MoviesService', () => {
  let service: MoviesService;
  let movieRepo: any;
  let ratingRepo: any;
  let watchlistRepo: any;
  let cacheManager: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MoviesService,
        {
          provide: getRepositoryToken(Movie),
          useValue: {
            findOne: jest.fn().mockResolvedValue(mockMovie),
            find: jest.fn().mockResolvedValue([mockMovie]),
            findAndCount: jest.fn().mockResolvedValue([[mockMovie], 1]),
            create: jest.fn().mockReturnValue(mockMovie),
            save: jest.fn().mockResolvedValue(mockMovie),
            query: jest.fn().mockResolvedValue([]),
            createQueryBuilder: jest.fn().mockReturnValue(createMockQB()),
          },
        },
        {
          provide: getRepositoryToken(Rating),
          useValue: {
            findOne: jest.fn().mockResolvedValue(null),
            find: jest.fn().mockResolvedValue([]),
            create: jest.fn().mockReturnValue({ userId: 'u1', movieId: 'm1', rating: 8 }),
            save: jest.fn().mockResolvedValue({ rating: 8 }),
            remove: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: getRepositoryToken(Watchlist),
          useValue: {
            findOne: jest.fn().mockResolvedValue(null),
            find: jest.fn().mockResolvedValue([]),
            findAndCount: jest.fn().mockResolvedValue([[], 0]),
            create: jest.fn().mockReturnValue({ userId: 'u1', movieId: 'm1', isFavorite: false }),
            save: jest.fn().mockResolvedValue({ isFavorite: false }),
            remove: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
            del: jest.fn().mockResolvedValue(undefined),
            store: { keys: jest.fn().mockResolvedValue(['movies:list:page:1', `movie:${mockMovie.id}:user:anon`]) },
          },
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('https://image.tmdb.org/t/p') },
        },
      ],
    }).compile();

    service = module.get<MoviesService>(MoviesService);
    movieRepo = module.get(getRepositoryToken(Movie));
    ratingRepo = module.get(getRepositoryToken(Rating));
    watchlistRepo = module.get(getRepositoryToken(Watchlist));
    cacheManager = module.get(CACHE_MANAGER);
  });

  it('should be defined', () => expect(service).toBeDefined());

  describe('findAll', () => {
    it('should return paginated movies', async () => {
      const result = await service.findAll({ page: 1, limit: 20 });
      expect(result.data).toBeDefined();
      expect(result.meta.page).toBe(1);
    });

    it('should use averageRating stored on movie row (no subquery)', async () => {
      const result = await service.findAll({ page: 1, limit: 20 });
      expect(result.data[0].averageRating).toBe(8.5);
      expect(result.data[0].ratingsCount).toBe(12);
    });

    it('should return cached result if available', async () => {
      const cached = { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false } };
      cacheManager.get.mockResolvedValue(cached);
      const result = await service.findAll({ page: 1, limit: 20 });
      expect(result).toEqual(cached);
      expect(movieRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('should return empty result without querying ratings when no movies match', async () => {
      movieRepo.createQueryBuilder.mockReturnValue(
        createMockQB({ getManyAndCount: jest.fn().mockResolvedValue([[], 0]) }),
      );
      const result = await service.findAll({ page: 1, limit: 20, search: 'nonexistent title xyz' });
      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
    });

    it('should apply search filter (uses GIN trigram index via ILIKE)', async () => {
      const mockQB = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      await service.findAll({ page: 1, limit: 20, search: 'batman' });
      expect(mockQB.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('ILIKE'),
        expect.objectContaining({ search: '%batman%' }),
      );
    });

    it('should apply genreId filter', async () => {
      const mockQB = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      await service.findAll({ page: 1, limit: 20, genreId: 28 });
      expect(mockQB.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('genre.id'), expect.objectContaining({ genreId: 28 }),
      );
    });

    it('should apply language filter', async () => {
      const mockQB = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      await service.findAll({ page: 1, limit: 20, language: 'fr' });
      expect(mockQB.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('originalLanguage'), expect.objectContaining({ language: 'fr' }),
      );
    });

    it('should apply year filter', async () => {
      const mockQB = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      await service.findAll({ page: 1, limit: 20, year: 2023 });
      expect(mockQB.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('YEAR'), expect.objectContaining({ year: 2023 }),
      );
    });

    it('should apply adult=false filter', async () => {
      const mockQB = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      await service.findAll({ page: 1, limit: 20, adult: false });
      expect(mockQB.andWhere).toHaveBeenCalledWith('movie.adult = false');
    });

    it('should sort by stored averageRating column directly', async () => {
      const mockQB = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      await service.findAll({ page: 1, limit: 20, sortBy: MovieSortField.AVERAGE_RATING, sortOrder: SortOrder.DESC });
      expect(mockQB.orderBy).toHaveBeenCalledWith('movie.averageRating', 'DESC', 'NULLS LAST');
    });

    it('should fetch user ratings and watchlist when userId provided', async () => {
      ratingRepo.find.mockResolvedValue([{ movieId: mockMovie.id, rating: '8' }]);
      watchlistRepo.find.mockResolvedValue([mockWatchlistItem]);
      await service.findAll({ page: 1, limit: 20 }, mockUser.id);
      expect(ratingRepo.find).toHaveBeenCalled();
      expect(watchlistRepo.find).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a movie with stored ratings', async () => {
      const result = await service.findOne('movie-uuid-1');
      expect(result.averageRating).toBe(8.5);
      expect(result.ratingsCount).toBe(12);
    });

    it('should include posterUrl and backdropUrl', async () => {
      const result = await service.findOne('movie-uuid-1');
      expect(result.posterUrl).toContain('/poster.jpg');
      expect(result.backdropUrl).toContain('/backdrop.jpg');
    });

    it('should throw NotFoundException when movie not found', async () => {
      movieRepo.createQueryBuilder.mockReturnValue(
        createMockQB({ getOne: jest.fn().mockResolvedValue(null) }),
      );
      await expect(service.findOne('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('should include user rating and watchlist when authenticated', async () => {
      ratingRepo.findOne.mockResolvedValue({ rating: '8' });
      watchlistRepo.findOne.mockResolvedValue(mockWatchlistItem);
      const result = await service.findOne('movie-uuid-1', mockUser.id);
      expect(result.userRating).toBe(8);
      expect(result.inWatchlist).toBe(true);
      expect(result.isFavorite).toBe(true);
    });

    it('should return cached result', async () => {
      cacheManager.get.mockResolvedValue({ id: mockMovie.id, title: 'Cached' });
      const result = await service.findOne('movie-uuid-1');
      expect(result.title).toBe('Cached');
    });
  });

  describe('rateMovie', () => {
    it('should create rating and refresh stored stats on movie row', async () => {
      movieRepo.findOne.mockResolvedValue(mockMovie);
      ratingRepo.findOne.mockResolvedValue(null);
      movieRepo.createQueryBuilder.mockReturnValue(createMockQB());

      await service.rateMovie('movie-uuid-1', mockUser, { rating: 8 });

      expect(ratingRepo.save).toHaveBeenCalled();
      expect(movieRepo.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE movies'),
        ['movie-uuid-1'],
      );
    });

    it('should update existing rating', async () => {
      const existing = { id: 'r1', userId: mockUser.id, movieId: 'movie-uuid-1', rating: 7 };
      movieRepo.findOne.mockResolvedValue(mockMovie);
      ratingRepo.findOne.mockResolvedValue(existing);
      movieRepo.createQueryBuilder.mockReturnValue(createMockQB());

      await service.rateMovie('movie-uuid-1', mockUser, { rating: 9 });
      expect(ratingRepo.save).toHaveBeenCalledWith(expect.objectContaining({ rating: 9 }));
    });

    it('should throw NotFoundException if movie not found', async () => {
      movieRepo.findOne.mockResolvedValue(null);
      await expect(service.rateMovie('bad-id', mockUser, { rating: 8 })).rejects.toThrow(NotFoundException);
    });
  });

  describe('removeRating', () => {
    it('should remove rating and refresh stored stats', async () => {
      movieRepo.findOne.mockResolvedValue(mockMovie);
      ratingRepo.findOne.mockResolvedValue({ id: 'r1', rating: 7 });

      const result = await service.removeRating('movie-uuid-1', mockUser);
      expect(result.message).toContain('removed');
      expect(ratingRepo.remove).toHaveBeenCalled();
      expect(movieRepo.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE movies'), ['movie-uuid-1'],
      );
    });

    it('should throw if movie not found', async () => {
      movieRepo.findOne.mockResolvedValue(null);
      await expect(service.removeRating('bad-id', mockUser)).rejects.toThrow(NotFoundException);
    });

    it('should throw if rating does not exist', async () => {
      movieRepo.findOne.mockResolvedValue(mockMovie);
      ratingRepo.findOne.mockResolvedValue(null);
      await expect(service.removeRating('movie-uuid-1', mockUser)).rejects.toThrow(NotFoundException);
    });
  });

  describe('addToWatchlist', () => {
    it('should add movie to watchlist', async () => {
      movieRepo.findOne.mockResolvedValue(mockMovie);
      watchlistRepo.findOne.mockResolvedValue(null);
      watchlistRepo.save.mockResolvedValue({ id: 'w1', isFavorite: false });
      await service.addToWatchlist('movie-uuid-1', mockUser, { isFavorite: false });
      expect(watchlistRepo.create).toHaveBeenCalled();
      expect(watchlistRepo.save).toHaveBeenCalled();
    });

    it('should update existing watchlist entry', async () => {
      const existing = { id: 'w1', isFavorite: false };
      movieRepo.findOne.mockResolvedValue(mockMovie);
      watchlistRepo.findOne.mockResolvedValue(existing);
      watchlistRepo.save.mockResolvedValue({ ...existing, isFavorite: true });
      await service.addToWatchlist('movie-uuid-1', mockUser, { isFavorite: true });
      expect(watchlistRepo.save).toHaveBeenCalledWith(expect.objectContaining({ isFavorite: true }));
    });

    it('should throw if movie not found', async () => {
      movieRepo.findOne.mockResolvedValue(null);
      await expect(service.addToWatchlist('bad-id', mockUser, {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('removeFromWatchlist', () => {
    it('should remove from watchlist', async () => {
      watchlistRepo.findOne.mockResolvedValue({ id: 'w1' });
      const result = await service.removeFromWatchlist('movie-uuid-1', mockUser);
      expect(result.message).toContain('Removed');
      expect(watchlistRepo.remove).toHaveBeenCalled();
    });

    it('should throw if not in watchlist', async () => {
      watchlistRepo.findOne.mockResolvedValue(null);
      await expect(service.removeFromWatchlist('movie-uuid-1', mockUser)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getUserWatchlist', () => {
    it('should return empty result when watchlist is empty', async () => {
      watchlistRepo.findAndCount.mockResolvedValue([[], 0]);
      const result = await service.getUserWatchlist(mockUser);
      expect(result.data).toHaveLength(0);
    });

    it('should use stored averageRating — no extra aggregation query', async () => {
      watchlistRepo.findAndCount.mockResolvedValue([[mockWatchlistItem], 1]);
      ratingRepo.find.mockResolvedValue([]);

      const result = await service.getUserWatchlist(mockUser, 1, 20);
      expect(result.data[0].averageRating).toBe(8.5);
      // Confirm no createQueryBuilder call for ratings aggregation
      expect(ratingRepo.createQueryBuilder).toBeUndefined();
    });

    it('should respect pagination', async () => {
      watchlistRepo.findAndCount.mockResolvedValue([[], 0]);
      const result = await service.getUserWatchlist(mockUser, 2, 10);
      expect(result.meta.page).toBe(2);
      expect(result.meta.limit).toBe(10);
    });
  });

  describe('upsertMovies', () => {
    it('should upsert movies in chunks of 50', async () => {
      const qb = createMockQB();
      movieRepo.createQueryBuilder.mockReturnValue(qb);
      const movies = Array(60).fill({ tmdbId: 1, title: 'Movie' });
      await service.upsertMovies(movies);
      expect(qb.execute).toHaveBeenCalledTimes(2);
    });
  });

  describe('findByTmdbIds', () => {
    it('should return empty array for empty input', async () => {
      expect(await service.findByTmdbIds([])).toEqual([]);
    });

    it('should query by tmdbIds', async () => {
      const mockQB = createMockQB({ getMany: jest.fn().mockResolvedValue([mockMovie]) });
      movieRepo.createQueryBuilder.mockReturnValue(mockQB);
      const result = await service.findByTmdbIds([12345]);
      expect(result).toEqual([mockMovie]);
    });
  });
});
