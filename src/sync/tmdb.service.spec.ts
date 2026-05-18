import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import axios from 'axios';
import { TmdbService } from './tmdb.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockAxiosInstance = {
  get: jest.fn(),
  interceptors: {
    response: { use: jest.fn() },
  },
};

mockedAxios.create.mockReturnValue(mockAxiosInstance as any);

describe('TmdbService', () => {
  let service: TmdbService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockedAxios.create.mockReturnValue(mockAxiosInstance as any);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TmdbService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const map: Record<string, any> = {
                'tmdb.apiKey': 'test-api-key',
                'tmdb.baseUrl': 'https://api.themoviedb.org/3',
              };
              return map[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get<TmdbService>(TmdbService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getGenres', () => {
    it('should fetch and return genres', async () => {
      const mockGenres = [{ id: 28, name: 'Action' }];
      mockAxiosInstance.get.mockResolvedValue({ data: { genres: mockGenres } });

      const result = await service.getGenres();
      expect(result).toEqual(mockGenres);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/genre/movie/list');
    });
  });

  describe('getPopularMovies', () => {
    it('should fetch popular movies for a given page', async () => {
      const mockData = { page: 1, results: [], total_pages: 1, total_results: 0 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });

      const result = await service.getPopularMovies(1);
      expect(result).toEqual(mockData);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/movie/popular', { params: { page: 1 } });
    });

    it('should default to page 1', async () => {
      const mockData = { page: 1, results: [], total_pages: 1, total_results: 0 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });
      await service.getPopularMovies();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/movie/popular', { params: { page: 1 } });
    });
  });

  describe('getTopRatedMovies', () => {
    it('should fetch top rated movies', async () => {
      const mockData = { page: 2, results: [], total_pages: 5, total_results: 100 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });

      const result = await service.getTopRatedMovies(2);
      expect(result).toEqual(mockData);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/movie/top_rated', { params: { page: 2 } });
    });
  });

  describe('getNowPlayingMovies', () => {
    it('should fetch now-playing movies', async () => {
      const mockData = { page: 1, results: [], total_pages: 1, total_results: 0 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });

      await service.getNowPlayingMovies();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/movie/now_playing', { params: { page: 1 } });
    });
  });

  describe('getUpcomingMovies', () => {
    it('should fetch upcoming movies', async () => {
      const mockData = { page: 1, results: [], total_pages: 3, total_results: 60 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });

      const result = await service.getUpcomingMovies(1);
      expect(result).toEqual(mockData);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/movie/upcoming', { params: { page: 1 } });
    });
  });

  describe('getMovieDetails', () => {
    it('should fetch details for a specific movie', async () => {
      const mockDetail = { id: 123, title: 'Test', genres: [] };
      mockAxiosInstance.get.mockResolvedValue({ data: mockDetail });

      const result = await service.getMovieDetails(123);
      expect(result).toEqual(mockDetail);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/movie/123');
    });
  });

  describe('discoverMovies', () => {
    it('should discover movies with custom params', async () => {
      const mockData = { page: 1, results: [], total_pages: 1, total_results: 0 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });

      const result = await service.discoverMovies({ with_genres: '28' }, 1);
      expect(result).toEqual(mockData);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/discover/movie', {
        params: { with_genres: '28', page: 1 },
      });
    });

    it('should default to page 1 and empty params', async () => {
      const mockData = { page: 1, results: [], total_pages: 1, total_results: 0 };
      mockAxiosInstance.get.mockResolvedValue({ data: mockData });

      await service.discoverMovies();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/discover/movie', {
        params: { page: 1 },
      });
    });
  });
});
