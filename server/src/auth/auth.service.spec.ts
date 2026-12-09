import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const authService = new AuthService(
    {} as PrismaService,
    {} as JwtService,
    { get: () => '15m' } as unknown as ConfigService,
  );

  it('should hash password with Argon2id and verify it', async () => {
    const plain = 'SandiRahasia123!';
    const hash = await authService.hashPassword(plain);

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(plain);
    expect(await authService.verifyPassword(hash, plain)).toBe(true);
    expect(await authService.verifyPassword(hash, 'SandiSalah999!')).toBe(false);
  });
});
