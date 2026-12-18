import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export const WEBHOOK_EVENT_TYPE_MAX_LENGTH = 80;
export const WEBHOOK_EVENT_TYPE_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,3}$/;

export const WEBHOOK_ALLOWED_AGENT_STATUSES = [
  'IDLE',
  'WORKING',
  'WAITING',
  'COMPLETED',
  'ERROR',
] as const;

export type WebhookAllowedAgentStatus = (typeof WEBHOOK_ALLOWED_AGENT_STATUSES)[number];

function trimIfString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class WebhookActivityDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  activity_type?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  started_at?: string | null;

  @IsOptional()
  @IsISO8601({ strict: true })
  completed_at?: string | null;
}

export class WebhookMetricDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  label!: string;

  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  value!: string;
}

export class WebhookReportDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  summary!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item) => (typeof item === 'string' ? item.trim() : item)) : value,
  )
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(500, { each: true })
  pending_items?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item) => (typeof item === 'string' ? item.trim() : item)) : value,
  )
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(500, { each: true })
  urgent_items?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => WebhookMetricDto)
  metrics?: WebhookMetricDto[];
}

export class AgentWebhookDto {
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  event_id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(WEBHOOK_EVENT_TYPE_MAX_LENGTH)
  @Matches(WEBHOOK_EVENT_TYPE_PATTERN, {
    message: 'event_type harus berupa segmen huruf kecil, angka, atau underscore yang dipisah titik (2-4 segmen)',
  })
  event_type!: string;

  @IsISO8601({ strict: true })
  occurred_at!: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  agent_external_id?: string;

  @IsIn(WEBHOOK_ALLOWED_AGENT_STATUSES)
  status!: WebhookAllowedAgentStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => WebhookActivityDto)
  activity?: WebhookActivityDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WebhookReportDto)
  report?: WebhookReportDto;
}
