import { Test, TestingModule } from '@nestjs/testing';
import { PaginatedResponseDto } from '../common/pagination/paginated-response.dto';
import { User } from '../users/entities/user.entity';
import { FilterMoviesDto } from './dto/filter-movies.dto';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';

const mockUser: User = {
  id: 'user-uuid-1',
  email: 'test@test.com',
  username: 'tester',
  password: 'hashed',
  ratings: [],
  watchlist: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockMovieResponse = {
  id: 'movie-uuid-1',
  title: 'Test Movie',
  tmdbId: 12345,
  averageRating: 7.5,
  ratingsCount: 10,
  genres: [],
};

const mockPaginatedResponse = PaginatedResponseDto.create([mockMovieResponse], 1, 1, 20);

describe('MoviesController', () => {
  let controller: MoviesController;
  let service: jest.Mocked<MoviesService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MoviesController],
      providers: [
        {
          provide: MoviesService,
          useValue: {
            findAll: jest.fn().mockResolvedValue(mockPaginatedResponse),
            findOne: jest.fn().mockResolvedValue(mockMovieResponse),
            rateMovie: jest.fn().mockResolvedValue(mockMovieResponse),
            removeRating: jest.fn().mockResolvedValue({ message: 'Rating removed successfully' }),
            addToWatchlist: jest.fn().mockResolvedValue({ id: 'w1', isFavorite: false }),
            removeFromWatchlist: jest.fn().mockResolvedValue({ message: 'Removed from watchlist' }),
            getUserWatchlist: jest.fn().mockResolvedValue(mockPaginatedResponse),
          },
        },
      ],
    }).compile();

    controller = module.get<MoviesController>(MoviesController);
    service = module.get(MoviesService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated movies', async () => {
      const filter: FilterMoviesDto = { page: 1, limit: 20 };
      const result = await controller.findAll(filter, mockUser);
      expect(service.findAll).toHaveBeenCalledWith(filter, mockUser.id);
      expect(result).toEqual(mockPaginatedResponse);
    });

    it('should work without authenticated user', async () => {
      const filter: FilterMoviesDto = { page: 1, limit: 20 };
      await controller.findAll(filter, undefined);
      expect(service.findAll).toHaveBeenCalledWith(filter, undefined);
    });
  });

  describe('findOne', () => {
    it('should return a single movie', async () => {
      const result = await controller.findOne('movie-uuid-1', mockUser);
      expect(service.findOne).toHaveBeenCalledWith('movie-uuid-1', mockUser.id);
      expect(result).toEqual(mockMovieResponse);
    });

    it('should work without authenticated user', async () => {
      await controller.findOne('movie-uuid-1', undefined);
      expect(service.findOne).toHaveBeenCalledWith('movie-uuid-1', undefined);
    });
  });

  describe('rateMovie', () => {
    it('should rate a movie', async () => {
      const result = await controller.rateMovie('movie-uuid-1', { rating: 8 }, mockUser);
      expect(service.rateMovie).toHaveBeenCalledWith('movie-uuid-1', mockUser, { rating: 8 });
      expect(result).toEqual(mockMovieResponse);
    });
  });

  describe('removeRating', () => {
    it('should remove rating', async () => {
      const result = await controller.removeRating('movie-uuid-1', mockUser);
      expect(service.removeRating).toHaveBeenCalledWith('movie-uuid-1', mockUser);
      expect(result.message).toContain('removed');
    });
  });

  describe('addToWatchlist', () => {
    it('should add to watchlist', async () => {
      await controller.addToWatchlist('movie-uuid-1', { isFavorite: false }, mockUser);
      expect(service.addToWatchlist).toHaveBeenCalledWith('movie-uuid-1', mockUser, { isFavorite: false });
    });
  });

  describe('updateWatchlist', () => {
    it('should update watchlist entry', async () => {
      await controller.updateWatchlist('movie-uuid-1', { isFavorite: true }, mockUser);
      expect(service.addToWatchlist).toHaveBeenCalledWith('movie-uuid-1', mockUser, { isFavorite: true });
    });
  });

  describe('removeFromWatchlist', () => {
    it('should remove from watchlist', async () => {
      const result = await controller.removeFromWatchlist('movie-uuid-1', mockUser);
      expect(service.removeFromWatchlist).toHaveBeenCalledWith('movie-uuid-1', mockUser);
      expect(result.message).toContain('Removed');
    });
  });

  describe('getMyWatchlist', () => {
    it('should return user watchlist', async () => {
      await controller.getMyWatchlist({ page: 1, limit: 20 }, mockUser);
      expect(service.getUserWatchlist).toHaveBeenCalledWith(mockUser, 1, 20);
    });
  });
});
