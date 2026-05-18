import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { ApiPaginatedResponse } from '../common/decorators/api-paginated-response.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationDto } from '../common/pagination/pagination.dto';
import { User } from '../users/entities/user.entity';
import { FilterMoviesDto } from './dto/filter-movies.dto';
import { MovieResponseDto } from './dto/movie-response.dto';
import { RateMovieDto } from './dto/rate-movie.dto';
import { WatchlistDto } from './dto/watchlist.dto';
import { MoviesService } from './movies.service';

@ApiTags('Movies')
@ApiBearerAuth()         // class-level: Swagger shows the lock on all routes
@Controller('movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  // ── Public / optional-auth read routes ────────────────────────────────────

  @Get()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)  // overrides global guard; auth optional
  @ApiPaginatedResponse(MovieResponseDto)
  @ApiOperation({
    summary: 'List movies with pagination, search, and filtering',
    description: 'Authenticated users also receive personal rating + watchlist status.',
  })
  findAll(@Query() filter: FilterMoviesDto, @CurrentUser() user?: User) {
    return this.moviesService.findAll(filter, user?.id);
  }

  @Get(':id')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiParam({ name: 'id', description: 'Movie UUID or TMDB ID' })
  @ApiResponse({ status: 200, type: MovieResponseDto })
  @ApiOperation({ summary: 'Get movie details by UUID or TMDB ID' })
  findOne(@Param('id') id: string, @CurrentUser() user?: User) {
    return this.moviesService.findOne(id, user?.id);
  }


  @Get('me/watchlist')
  @ApiPaginatedResponse(MovieResponseDto)
  @ApiOperation({ summary: 'Get current user watchlist' })
  getMyWatchlist(@Query() pagination: PaginationDto, @CurrentUser() user: User) {
    return this.moviesService.getUserWatchlist(user, pagination.page, pagination.limit);
  }

  @Post(':id/rate')
  @ApiParam({ name: 'id', description: 'Movie UUID' })
  @ApiResponse({ status: 200, type: MovieResponseDto })
  @ApiOperation({
    summary: 'Rate a movie (1–10)',
    description: 'Submitting again updates your existing rating.',
  })
  rateMovie(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RateMovieDto,
    @CurrentUser() user: User,
  ) {
    return this.moviesService.rateMovie(id, user, dto);
  }

  @Delete(':id/rate')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Movie UUID' })
  @ApiOperation({ summary: 'Remove your rating for a movie' })
  removeRating(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.moviesService.removeRating(id, user);
  }

  @Post(':id/watchlist')
  @ApiParam({ name: 'id', description: 'Movie UUID' })
  @ApiOperation({
    summary: 'Add movie to watchlist',
    description: 'Set isFavorite=true to also mark as favorite.',
  })
  addToWatchlist(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WatchlistDto,
    @CurrentUser() user: User,
  ) {
    return this.moviesService.addToWatchlist(id, user, dto);
  }

  @Put(':id/watchlist')
  @ApiParam({ name: 'id', description: 'Movie UUID' })
  @ApiOperation({ summary: 'Update watchlist entry (e.g. toggle favorite)' })
  updateWatchlist(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WatchlistDto,
    @CurrentUser() user: User,
  ) {
    return this.moviesService.addToWatchlist(id, user, dto);
  }

  @Delete(':id/watchlist')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Movie UUID' })
  @ApiOperation({ summary: 'Remove movie from watchlist' })
  removeFromWatchlist(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.moviesService.removeFromWatchlist(id, user);
  }
}
