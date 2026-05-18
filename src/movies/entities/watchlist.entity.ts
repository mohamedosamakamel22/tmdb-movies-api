import { ApiProperty } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Movie } from './movie.entity';

@Entity('watchlist')
@Unique(['userId', 'movieId'])                              // one entry per user/movie; implicit index
@Index('idx_watchlist_user_id', ['userId'])                 // fetch user's full watchlist
@Index('idx_watchlist_user_favorite', ['userId', 'isFavorite'])  // filter by favorites
export class Watchlist {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  movieId: string;

  @ApiProperty({ description: 'Whether marked as favorite' })
  @Column({ default: false })
  isFavorite: boolean;

  @ManyToOne(() => User, (user) => user.watchlist, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => Movie, (movie) => movie.watchlistEntries, { onDelete: 'CASCADE' })
  movie: Movie;

  @ApiProperty()
  @CreateDateColumn()
  @Index('idx_watchlist_created_at')                        // ORDER BY addedAt DESC
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn()
  updatedAt: Date;
}
