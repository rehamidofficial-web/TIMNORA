import { Transform } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsMaxJsonBytes } from '../../offices/dto/create-office.dto.js';

const MAX_AVATAR_CONFIG_BYTES = 20 * 1024;

export class CreateAgentDto {
  @IsUUID()
  officeId!: string;

  @IsOptional()
  @IsUUID()
  roomId?: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(120)
  role!: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(120)
  externalId?: string;

  @IsOptional()
  @IsObject()
  @IsMaxJsonBytes(MAX_AVATAR_CONFIG_BYTES, {
    message: `avatarConfig maksimal ${MAX_AVATAR_CONFIG_BYTES} byte`,
  })
  avatarConfig?: Record<string, unknown>;
}
