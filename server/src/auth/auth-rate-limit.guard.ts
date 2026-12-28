import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { InMemoryRateLimiter, parsePositiveIntEnv } from '../webhooks/rate-limiter.service.js';

export const DEFAULT_AUTH_ATTEMPTS_PER_IP = 30;
export const DEFAULT_AUTH_ATTEMPTS_PER_EMAIL = 10;
export const DEFAULT_AUTH_WINDOW_SECONDS = 15 * 60;

/** Membatasi login dan daftar agar tidak bisa ditebak-tebak (per alamat IP dan per email). */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly limiter = new InMemoryRateLimiter();
  private readonly perIp: number;
  private readonly perEmail: number;
  private readonly windowSeconds: number;

  constructor(@Optional() config?: ConfigService) {
    const getEnv = (key: string) => (config ? config.get<unknown>(key) : process.env[key]);
    this.perIp = parsePositiveIntEnv(getEnv('AUTH_RATE_LIMIT_PER_IP'), DEFAULT_AUTH_ATTEMPTS_PER_IP, 100_000);
    this.perEmail = parsePositiveIntEnv(getEnv('AUTH_RATE_LIMIT_PER_EMAIL'), DEFAULT_AUTH_ATTEMPTS_PER_EMAIL, 100_000);
    this.windowSeconds = parsePositiveIntEnv(
      getEnv('AUTH_RATE_LIMIT_WINDOW_SECONDS'),
      DEFAULT_AUTH_WINDOW_SECONDS,
      86_400,
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    const route = request.path.endsWith('/register') ? 'register' : 'login';

    const checks = [this.limiter.consume(`ip:${route}:${ip}`, this.perIp, this.windowSeconds)];
    const body = request.body as { email?: unknown } | undefined;
    if (body && typeof body.email === 'string' && body.email.length > 0 && body.email.length <= 254) {
      checks.push(
        this.limiter.consume(`email:${route}:${body.email.trim().toLowerCase()}`, this.perEmail, this.windowSeconds),
      );
    }

    const blocked = checks.find((check) => !check.allowed);
    if (blocked) {
      response.setHeader('Retry-After', String(Math.max(1, blocked.retryAfterSeconds)));
      throw new HttpException('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
