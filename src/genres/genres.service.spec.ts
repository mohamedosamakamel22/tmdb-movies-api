import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Genre } from './entities/genre.entity';
import { GenresService } from './genres.service';

const mockGenres: Genre[] = [
  { id: 28, name: 'Action', movies: [] },
  { id: 12, name: 'Adventure', movies: [] },
];

describe('GenresService', () => {
  let service: GenresService;
  let repo: any;
  let cacheManager: any;

  beforeEach(async () => {
    const qb = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orUpdate: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GenresService,
        {
          provide: getRepositoryToken(Genre),
          useValue: {
            find: jest.fn().mockResolvedValue(mockGenres),
            findOne: jest.fn(),
            createQueryBuilder: jest.fn().mockReturnValue(qb),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<GenresService>(GenresService);
    repo = module.get(getRepositoryToken(Genre));
    cacheManager = module.get(CACHE_MANAGER);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return cached genres if available', async () => {
      cacheManager.get.mockResolvedValue(mockGenres);
      const result = await service.findAll();
      expect(result).toEqual(mockGenres);
      expect(repo.find).not.toHaveBeenCalled();
    });

    it('should fetch from db and cache when not in cache', async () => {
      cacheManager.get.mockResolvedValue(null);
      const result = await service.findAll();
      expect(result).toEqual(mockGenres);
      expect(repo.find).toHaveBeenCalled();
      expect(cacheManager.set).toHaveBeenCalled();
    });
  });

  describe('findById', () => {
    it('should return a genre by id', async () => {
      repo.findOne.mockResolvedValue(mockGenres[0]);
      const result = await service.findById(28);
      expect(result).toEqual(mockGenres[0]);
    });
  });

  describe('upsertMany', () => {
    it('should upsert genres and clear cache', async () => {
      await service.upsertMany(mockGenres);
      expect(cacheManager.del).toHaveBeenCalledWith('genres:all');
    });
  });
});
