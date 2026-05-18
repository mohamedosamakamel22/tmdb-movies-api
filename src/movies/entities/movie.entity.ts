import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Genre } from '../../genres/entities/genre.entity';
import { Rating } from './rating.entity';
import { Watchlist } from './watchlist.entity';

@Entity('movies')
// Composite index for the most common sort + adult filter combo
@Index('idx_movies_popularity_adult', ['popularity', 'adult'])
@Index('idx_movies_release_date_adult', ['releaseDate', 'adult'])
export class Movie {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: 'TMDB movie ID' })
  @Column({ unique: true })
  @Index('idx_movies_tmdb_id')  // fast upsert lookup
  tmdbId: number;

  @ApiProperty()
  @Column()
  // GIN trigram index (pg_trgm) is created by DatabaseInitService for ILIKE search
  title: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  originalTitle: string;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  overview: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  posterPath: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  backdropPath: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  @Index('idx_movies_release_date')   // ORDER BY, EXTRACT(YEAR) filter
  releaseDate: string;

  @ApiProperty({ description: 'TMDB vote average' })
  @Column({ type: 'decimal', precision: 4, scale: 2, default: 0 })
  @Index('idx_movies_tmdb_vote_avg')  // ORDER BY tmdbVoteAverage
  tmdbVoteAverage: number;

  @ApiProperty()
  @Column({ default: 0 })
  tmdbVoteCount: number;

  @ApiProperty({ description: 'Community average rating (1-10), stored and updated on every rating write' })
  @Column({ type: 'decimal', precision: 4, scale: 2, nullable: true, default: null })
  @Index('idx_movies_avg_rating')     // ORDER BY averageRating
  averageRating: number | null;

  @ApiProperty({ description: 'Total number of community ratings' })
  @Column({ default: 0 })
  ratingsCount: number;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  @Index('idx_movies_popularity')     // default ORDER BY
  popularity: number;

  @ApiPropertyOptional()
  @Column({ default: false })
  @Index('idx_movies_adult')          // WHERE adult = false filter
  adult: boolean;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  @Index('idx_movies_language')       // WHERE originalLanguage = ?
  originalLanguage: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  status: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  runtime: number;

  @ApiPropertyOptional()
  @Column({ type: 'bigint', default: 0 })
  budget: number;

  @ApiPropertyOptional()
  @Column({ type: 'bigint', default: 0 })
  revenue: number;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  tagline: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  homepage: string;

  @ApiPropertyOptional()
  @Column({ nullable: true })
  imdbId: string;

  @ManyToMany(() => Genre, (genre) => genre.movies, { cascade: true, eager: true })
  @JoinTable({
    name: 'movie_genres',
    joinColumn: { name: 'movie_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'genre_id', referencedColumnName: 'id' },
  })
  genres: Genre[];

  @OneToMany(() => Rating, (rating) => rating.movie)
  ratings: Rating[];

  @OneToMany(() => Watchlist, (watchlist) => watchlist.movie)
  watchlistEntries: Watchlist[];

  @ApiProperty()
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn()
  updatedAt: Date;
}
