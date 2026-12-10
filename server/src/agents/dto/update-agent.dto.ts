import { Transform } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { IsMaxJsonBytes } from '../../offices/dto/create-office.dto.js';

const MAX_AVATAR_CONFIG_BYTES = 20 * 1024;

export class UpdateAgentDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  roomId?: string | null;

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
  @MaxLength(120)
  role?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(120)
  externalId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsObject()
  @IsMaxJsonBytes(MAX_AVATAR_CONFIG_BYTES, {
    message: `avatarConfig maksimal ${MAX_AVATAR_CONFIG_BYTES} byte`,
  })
  avatarConfig?: Record<string, unknown> | null;
}
