import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity, Index, ManyToMany, PrimaryColumn } from 'typeorm';
import { Movie } from '../../movies/entities/movie.entity';

@Entity('genres')
export class Genre {
  @ApiProperty({ description: 'TMDB genre ID' })
  @PrimaryColumn()
  id: number;

  @ApiProperty()
  @Column()
  @Index('idx_genres_name')   // ORDER BY name ASC in findAll
  name: string;

  @ManyToMany(() => Movie, (movie) => movie.genres)
  movies: Movie[];
}
