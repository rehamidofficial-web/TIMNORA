import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiterStore {
  consume(key: string, limit: number, windowSeconds: number): RateLimitResult;
  isBlocked(key: string, limit: number): RateLimitResult;
  reset(): void;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export const DEFAULT_WEBHOOK_RATE_LIMIT_PER_CONNECTION = 60;
export const DEFAULT_WEBHOOK_RATE_LIMIT_WINDOW_SECONDS = 60;
export const DEFAULT_WEBHOOK_RATE_LIMIT_PER_IP = 300;
export const DEFAULT_WEBHOOK_AUTH_FAIL_MAX = 20;
export const DEFAULT_WEBHOOK_AUTH_FAIL_WINDOW_SECONDS = 300;

export function parsePositiveIntEnv(raw: unknown, fallback: number, max: number): number {
  if (raw === undefined || raw === null || raw === '') {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    return fallback;
  }
  return parsed;
}

export class InMemoryRateLimiter implements RateLimiterStore {
  private readonly store = new Map<string, RateLimitEntry>();
  private readonly now: () => number;
  private readonly maxKeys: number;

  constructor(options?: { now?: () => number; maxKeys?: number }) {
    this.now = options?.now ?? (() => Date.now());
    this.maxKeys = options?.maxKeys ?? 10_000;
  }

  private pruneExpired(nowMs: number): void {
    for (const [key, entry] of this.store) {
      if (entry.resetAt <= nowMs) {
        this.store.delete(key);
      }
    }
  }

  private ensureCapacity(nowMs: number): void {
    if (this.store.size < this.maxKeys) {
      return;
    }
    this.pruneExpired(nowMs);
    while (this.store.size >= this.maxKeys) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  consume(key: string, limit: number, windowSeconds: number): RateLimitResult {
    const nowMs = this.now();
    const existing = this.store.get(key);

    if (!existing || existing.resetAt <= nowMs) {
      if (existing) {
        this.store.delete(key);
      }
      this.ensureCapacity(nowMs);
      const resetAt = nowMs + windowSeconds * 1000;
      this.store.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000));
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds: 0,
    };
  }

  isBlocked(key: string, limit: number): RateLimitResult {
    const nowMs = this.now();
    const existing = this.store.get(key);
    if (!existing || existing.resetAt <= nowMs) {
      if (existing) {
        this.store.delete(key);
      }
      return {
        allowed: true,
        limit,
        remaining: limit,
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000));
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

@Injectable()
export class WebhookRateLimiterService {
  private readonly limiter = new InMemoryRateLimiter();
  readonly perConnectionLimit: number;
  readonly windowSeconds: number;
  readonly perIpLimit: number;
  readonly authFailMax: number;
  readonly authFailWindowSeconds: number;

  constructor(@Optional() config?: ConfigService) {
    const getEnv = (key: string) => (config ? config.get<unknown>(key) : process.env[key]);
    this.perConnectionLimit = parsePositiveIntEnv(
      getEnv('WEBHOOK_RATE_LIMIT_PER_CONNECTION'),
      DEFAULT_WEBHOOK_RATE_LIMIT_PER_CONNECTION,
      100_000,
    );
    this.windowSeconds = parsePositiveIntEnv(
      getEnv('WEBHOOK_RATE_LIMIT_WINDOW_SECONDS'),
      DEFAULT_WEBHOOK_RATE_LIMIT_WINDOW_SECONDS,
      86_400,
    );
    this.perIpLimit = parsePositiveIntEnv(
      getEnv('WEBHOOK_RATE_LIMIT_PER_IP'),
      DEFAULT_WEBHOOK_RATE_LIMIT_PER_IP,
      100_000,
    );
    this.authFailMax = parsePositiveIntEnv(
      getEnv('WEBHOOK_AUTH_FAIL_MAX'),
      DEFAULT_WEBHOOK_AUTH_FAIL_MAX,
      10_000,
    );
    this.authFailWindowSeconds = parsePositiveIntEnv(
      getEnv('WEBHOOK_AUTH_FAIL_WINDOW_SECONDS'),
      DEFAULT_WEBHOOK_AUTH_FAIL_WINDOW_SECONDS,
      86_400,
    );
  }

  checkIpGeneral(ip: string): RateLimitResult {
    return this.limiter.consume(`ip:${ip}`, this.perIpLimit, this.windowSeconds);
  }

  isIpAuthBlocked(ip: string): RateLimitResult {
    return this.limiter.isBlocked(`auth_fail:${ip}`, this.authFailMax);
  }

  recordIpAuthFailure(ip: string): RateLimitResult {
    return this.limiter.consume(`auth_fail:${ip}`, this.authFailMax, this.authFailWindowSeconds);
  }

  checkConnection(connectionId: string): RateLimitResult {
    return this.limiter.consume(`conn:${connectionId}`, this.perConnectionLimit, this.windowSeconds);
  }

  reset(): void {
    this.limiter.reset();
  }
}
