import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Genre } from '../../genres/entities/genre.entity';
import { Movie } from '../entities/movie.entity';
import { Watchlist } from '../entities/watchlist.entity';

export class MovieResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() tmdbId: number;
  @ApiProperty() title: string;
  @ApiPropertyOptional() originalTitle: string;
  @ApiPropertyOptional() overview: string;
  @ApiPropertyOptional() posterPath: string;
  @ApiPropertyOptional() posterUrl: string | null;
  @ApiPropertyOptional() backdropPath: string;
  @ApiPropertyOptional() backdropUrl: string | null;
  @ApiPropertyOptional() releaseDate: string;
  @ApiProperty() tmdbVoteAverage: number;
  @ApiProperty() tmdbVoteCount: number;
  @ApiProperty() popularity: number;
  @ApiProperty({ description: 'Average rating from user ratings (1-10)' }) averageRating: number | null;
  @ApiProperty({ description: 'Total number of user ratings' }) ratingsCount: number;
  @ApiPropertyOptional({ description: "Current user's rating (if authenticated)" }) userRating: number | null;
  @ApiPropertyOptional({ description: 'Whether in current user watchlist' }) inWatchlist: boolean;
  @ApiPropertyOptional({ description: 'Whether marked as favorite by current user' }) isFavorite: boolean;
  @ApiPropertyOptional() adult: boolean;
  @ApiPropertyOptional() originalLanguage: string;
  @ApiPropertyOptional() status: string;
  @ApiPropertyOptional() runtime: number;
  @ApiPropertyOptional() tagline: string;
  @ApiProperty({ type: () => [Genre] }) genres: Genre[];
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static from(
    movie: Movie,
    userRatingMap: Map<string, number>,
    userWatchlistMap: Map<string, Watchlist>,
    imageBaseUrl: string,
  ): MovieResponseDto {
    const dto = new MovieResponseDto();
    const watchlistItem = userWatchlistMap.get(movie.id);

    dto.id = movie.id;
    dto.tmdbId = movie.tmdbId;
    dto.title = movie.title;
    dto.originalTitle = movie.originalTitle;
    dto.overview = movie.overview;
    dto.posterPath = movie.posterPath;
    dto.posterUrl = movie.posterPath ? `${imageBaseUrl}/w500${movie.posterPath}` : null;
    dto.backdropPath = movie.backdropPath;
    dto.backdropUrl = movie.backdropPath ? `${imageBaseUrl}/original${movie.backdropPath}` : null;
    dto.releaseDate = movie.releaseDate;
    dto.tmdbVoteAverage = parseFloat(movie.tmdbVoteAverage as any) || 0;
    dto.tmdbVoteCount = movie.tmdbVoteCount;
    dto.popularity = parseFloat(movie.popularity as any) || 0;
    dto.averageRating = movie.averageRating ? parseFloat(movie.averageRating as any) : null;
    dto.ratingsCount = movie.ratingsCount || 0;
    dto.userRating = userRatingMap.get(movie.id) ?? null;
    dto.inWatchlist = !!watchlistItem;
    dto.isFavorite = watchlistItem?.isFavorite ?? false;
    dto.adult = movie.adult;
    dto.originalLanguage = movie.originalLanguage;
    dto.status = movie.status;
    dto.runtime = movie.runtime;
    dto.tagline = movie.tagline;
    dto.genres = movie.genres ?? [];
    dto.createdAt = movie.createdAt;
    dto.updatedAt = movie.updatedAt;

    return dto;
  }
}
