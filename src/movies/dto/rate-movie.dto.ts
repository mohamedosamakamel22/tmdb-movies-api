import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';

export class RateMovieDto {
  @ApiProperty({ minimum: 1, maximum: 10, description: 'Rating from 1 to 10' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(10)
  rating: number;
}
