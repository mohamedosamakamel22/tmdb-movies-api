import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cache } from 'cache-manager';
import { Repository } from 'typeorm';
import { Genre } from './entities/genre.entity';

const GENRES_CACHE_KEY = 'genres:all';

@Injectable()
export class GenresService {
  constructor(
    @InjectRepository(Genre)
    private readonly genreRepository: Repository<Genre>,
    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,
  ) {}

  async findAll(): Promise<Genre[]> {
    const cached = await this.cacheManager.get<Genre[]>(GENRES_CACHE_KEY);
    if (cached) return cached;

    const genres = await this.genreRepository.find({ order: { name: 'ASC' } });
    await this.cacheManager.set(GENRES_CACHE_KEY, genres, 3600);
    return genres;
  }

  async findById(id: number): Promise<Genre | null> {
    return this.genreRepository.findOne({ where: { id } });
  }

  async upsertMany(genres: { id: number; name: string }[]): Promise<void> {
    await this.genreRepository
      .createQueryBuilder()
      .insert()
      .into(Genre)
      .values(genres)
      .orUpdate(['name'], ['id'])
      .execute();

    await this.cacheManager.del(GENRES_CACHE_KEY);
  }
}
