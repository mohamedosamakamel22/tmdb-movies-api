import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class WatchlistDto {
  @ApiPropertyOptional({ description: 'Mark as favorite', default: false })
  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean = false;
}
