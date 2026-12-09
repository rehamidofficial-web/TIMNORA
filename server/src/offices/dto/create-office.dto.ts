import { Transform } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateBy,
  type ValidationOptions,
} from 'class-validator';

const MAX_LAYOUT_CONFIG_BYTES = 20 * 1024;

export function IsMaxJsonBytes(maxBytes: number, validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isMaxJsonBytes',
      validator: {
        validate(value: unknown) {
          if (value === undefined || value === null) {
            return true;
          }
          if (typeof value !== 'object' || Array.isArray(value)) {
            return false;
          }
          try {
            return Buffer.byteLength(JSON.stringify(value), 'utf8') <= maxBytes;
          } catch {
            return false;
          }
        },
        defaultMessage() {
          return `layoutConfig maksimal ${maxBytes} byte`;
        },
      },
    },
    validationOptions,
  );
}

export class CreateOfficeDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsObject()
  @IsMaxJsonBytes(MAX_LAYOUT_CONFIG_BYTES)
  layoutConfig?: Record<string, unknown>;
}
