import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateConnectionDto {
  @IsOptional()
  @IsString({ message: 'name harus berupa teks' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(100, { message: 'name maksimal 100 karakter' })
  name?: string;
}
