import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaginationDto } from '../../common/pagination/pagination.dto';

export enum MovieSortField {
  POPULARITY = 'popularity',
  RELEASE_DATE = 'releaseDate',
  TITLE = 'title',
  VOTE_AVERAGE = 'tmdbVoteAverage',
  AVERAGE_RATING = 'averageRating',
  RATINGS_COUNT = 'ratingsCount',
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export class FilterMoviesDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Search by title or overview' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by genre ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  genreId?: number;

  @ApiPropertyOptional({ description: 'Filter by original language code (e.g. en, fr)' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ description: 'Filter by release year' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  year?: number;

  @ApiPropertyOptional({ description: 'Only show adult content', default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  adult?: boolean = false;

  @ApiPropertyOptional({
    enum: MovieSortField,
    default: MovieSortField.POPULARITY,
  })
  @IsOptional()
  @IsString()
  sortBy?: MovieSortField = MovieSortField.POPULARITY;

  @ApiPropertyOptional({ enum: SortOrder, default: SortOrder.DESC })
  @IsOptional()
  @IsString()
  sortOrder?: SortOrder = SortOrder.DESC;
}
