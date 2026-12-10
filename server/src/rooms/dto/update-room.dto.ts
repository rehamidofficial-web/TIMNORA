import { Transform } from 'class-transformer';
import {
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsMaxJsonBytes } from '../../offices/dto/create-office.dto.js';

const MAX_ROOM_CONFIG_BYTES = 20 * 1024;

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(40)
  roomType?: string;

  @IsOptional()
  @IsNumber()
  positionX?: number;

  @IsOptional()
  @IsNumber()
  positionY?: number;

  @IsOptional()
  @IsNumber()
  positionZ?: number;

  @IsOptional()
  @IsObject()
  @IsMaxJsonBytes(MAX_ROOM_CONFIG_BYTES, {
    message: `config maksimal ${MAX_ROOM_CONFIG_BYTES} byte`,
  })
  config?: Record<string, unknown>;
}
