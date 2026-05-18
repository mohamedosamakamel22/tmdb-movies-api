import { CacheInterceptor, CacheTTL } from '@nestjs/cache-manager';
import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { GenresService } from './genres.service';

@ApiTags('Genres')
@Public()                           // all genre routes are public
@UseInterceptors(CacheInterceptor)  // class-level Redis cache (URL as key)
@CacheTTL(3600)                     // 1-hour cache — genre list rarely changes
@Controller('genres')
export class GenresController {
  constructor(private readonly genresService: GenresService) {}

  @Get()
  @ApiOperation({ summary: 'List all movie genres' })
  findAll() {
    return this.genresService.findAll();
  }
}
