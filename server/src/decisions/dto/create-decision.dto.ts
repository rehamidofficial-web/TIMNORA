import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export const DECISION_VALUES = ['APPROVED', 'REJECTED', 'NOTE'] as const;
export type DecisionValue = (typeof DECISION_VALUES)[number];

function trimIfString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateDecisionDto {
  /** Teks item yang diputuskan, sama persis dengan isi pending_items dari laporan agen. */
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  item!: string;

  @IsIn(DECISION_VALUES)
  decision!: DecisionValue;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(1000)
  note?: string;
}
