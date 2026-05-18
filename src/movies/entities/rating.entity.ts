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

@Entity('ratings')
@Unique(['userId', 'movieId'])                          // prevents duplicate ratings; also creates the index
@Index('idx_ratings_movie_id', ['movieId'])             // AVG/COUNT aggregation per movie
@Index('idx_ratings_user_id', ['userId'])               // fetch all ratings by a user
export class Rating {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  movieId: string;

  @ApiProperty({ minimum: 1, maximum: 10 })
  @Column({ type: 'decimal', precision: 3, scale: 1 })
  rating: number;

  @ManyToOne(() => User, (user) => user.ratings, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => Movie, (movie) => movie.ratings, { onDelete: 'CASCADE' })
  movie: Movie;

  @ApiProperty()
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn()
  updatedAt: Date;
}
