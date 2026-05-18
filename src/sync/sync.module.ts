import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Genre } from '../genres/entities/genre.entity';
import { GenresModule } from '../genres/genres.module';
import { Movie } from '../movies/entities/movie.entity';
import { MoviesModule } from '../movies/movies.module';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';
import { TmdbService } from './tmdb.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Movie, Genre]),
    MoviesModule,
    GenresModule,
  ],
  controllers: [SyncController],
  providers: [SyncService, TmdbService],
  exports: [SyncService, TmdbService],
})
export class SyncModule {}
