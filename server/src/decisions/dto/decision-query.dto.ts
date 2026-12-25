import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class DecisionQueryDto {
  /** Hanya untuk agen: ambil keputusan yang datang setelah keputusan dengan id ini. */
  @IsOptional()
  @IsUUID()
  after?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;
}
