import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AuthRateLimitGuard } from './auth-rate-limit.guard.js';

function contextFor(ip: string, path: string, email?: string) {
  const headers: Record<string, string> = {};
  const request = { ip, path, socket: {}, body: email ? { email } : {} };
  const response = { setHeader: (k: string, v: string) => (headers[k] = v) };
  return {
    headers,
    ctx: { switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as never,
  };
}

describe('AuthRateLimitGuard', () => {
  it('memblokir email yang dicoba terlalu sering dan memberi Retry-After', () => {
    const guard = new AuthRateLimitGuard();
    for (let i = 0; i < 10; i += 1) {
      expect(guard.canActivate(contextFor('1.1.1.1', '/api/v1/auth/login', 'a@b.id').ctx)).toBe(true);
    }
    const last = contextFor('1.1.1.1', '/api/v1/auth/login', 'a@b.id');
    expect(() => guard.canActivate(last.ctx)).toThrow(HttpException);
    expect(Number(last.headers['Retry-After'])).toBeGreaterThan(0);
  });

  it('email lain dari IP yang sama masih boleh, dan login berbeda dari daftar', () => {
    const guard = new AuthRateLimitGuard();
    for (let i = 0; i < 10; i += 1) guard.canActivate(contextFor('2.2.2.2', '/auth/login', 'x@b.id').ctx);
    expect(guard.canActivate(contextFor('2.2.2.2', '/auth/login', 'y@b.id').ctx)).toBe(true);
    expect(guard.canActivate(contextFor('2.2.2.2', '/auth/register', 'x@b.id').ctx)).toBe(true);
  });

  it('membatasi per IP walau email selalu berganti', () => {
    const guard = new AuthRateLimitGuard();
    for (let i = 0; i < 30; i += 1) guard.canActivate(contextFor('3.3.3.3', '/auth/login', `u${i}@b.id`).ctx);
    expect(() => guard.canActivate(contextFor('3.3.3.3', '/auth/login', 'baru@b.id').ctx)).toThrow(HttpException);
  });
});
