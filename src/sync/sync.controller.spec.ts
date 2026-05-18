import { Test, TestingModule } from '@nestjs/testing';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

describe('SyncController', () => {
  let controller: SyncController;
  let service: jest.Mocked<SyncService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SyncController],
      providers: [
        {
          provide: SyncService,
          useValue: {
            syncAll: jest.fn().mockResolvedValue({ genres: 19, movies: 500 }),
            syncGenres: jest.fn().mockResolvedValue(19),
            syncMovies: jest.fn().mockResolvedValue(500),
          },
        },
      ],
    }).compile();

    controller = module.get<SyncController>(SyncController);
    service = module.get(SyncService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('triggerSync', () => {
    it('should call syncAll and return result', async () => {
      const result = await controller.triggerSync();
      expect(service.syncAll).toHaveBeenCalled();
      expect(result).toEqual({ genres: 19, movies: 500 });
    });
  });

  describe('syncGenres', () => {
    it('should call syncGenres and return count', async () => {
      const result = await controller.syncGenres();
      expect(service.syncGenres).toHaveBeenCalled();
      expect(result).toEqual({ genres: 19 });
    });
  });

  describe('syncMovies', () => {
    it('should call syncMovies and return count', async () => {
      const result = await controller.syncMovies();
      expect(service.syncMovies).toHaveBeenCalled();
      expect(result).toEqual({ movies: 500 });
    });
  });
});
