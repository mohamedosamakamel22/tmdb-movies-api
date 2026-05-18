import { Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SyncService } from './sync.service';

@ApiTags('Sync')
@ApiBearerAuth()              // class-level: all sync routes require auth
@UseGuards(JwtAuthGuard)      // class-level: explicit guard on all methods
@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Trigger a full TMDB data sync',
    description: 'Fetches latest movies and genres from TMDB and updates the local database.',
  })
  @ApiResponse({ status: 200, schema: { example: { genres: 19, movies: 2000 } } })
  triggerSync() {
    return this.syncService.syncAll();
  }

  @Post('genres')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync genres only from TMDB' })
  syncGenres() {
    return this.syncService.syncGenres().then((count) => ({ genres: count }));
  }

  @Post('movies')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync movies only from TMDB' })
  syncMovies() {
    return this.syncService.syncMovies().then((count) => ({ movies: count }));
  }
}
