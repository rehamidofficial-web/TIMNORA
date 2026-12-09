import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsMaxJsonBytes } from './create-office.dto.js';

const MAX_LAYOUT_CONFIG_BYTES = 20 * 1024;

export class UpdateOfficeDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsObject()
  @IsMaxJsonBytes(MAX_LAYOUT_CONFIG_BYTES)
  layoutConfig?: Record<string, unknown>;
}
