import { describe, expect, it } from 'vitest';
import {
  InMemoryRateLimiter,
  parsePositiveIntEnv,
} from './rate-limiter.service.js';

describe('InMemoryRateLimiter', () => {
  it('mengizinkan permintaan di bawah dan tepat di batas', () => {
    let now = 1_000_000;
    const limiter = new InMemoryRateLimiter({ now: () => now });

    const r1 = limiter.consume('conn:1', 3, 60);
    const r2 = limiter.consume('conn:1', 3, 60);
    const r3 = limiter.consume('conn:1', 3, 60);

    expect(r1).toEqual({ allowed: true, limit: 3, remaining: 2, retryAfterSeconds: 0 });
    expect(r2).toEqual({ allowed: true, limit: 3, remaining: 1, retryAfterSeconds: 0 });
    expect(r3).toEqual({ allowed: true, limit: 3, remaining: 0, retryAfterSeconds: 0 });
  });

  it('menolak permintaan melebihi batas dengan detik tunggu yang benar', () => {
    let now = 1_000_000;
    const limiter = new InMemoryRateLimiter({ now: () => now });

    limiter.consume('conn:1', 2, 60);
    limiter.consume('conn:1', 2, 60);
    now += 15_000;
    const r3 = limiter.consume('conn:1', 2, 60);

    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
    expect(r3.retryAfterSeconds).toBe(45);
  });

  it('mengizinkan kembali setelah jendela waktu berlalu', () => {
    let now = 1_000_000;
    const limiter = new InMemoryRateLimiter({ now: () => now });

    limiter.consume('conn:1', 1, 10);
    expect(limiter.consume('conn:1', 1, 10).allowed).toBe(false);

    now += 10_001;
    const after = limiter.consume('conn:1', 1, 10);
    expect(after.allowed).toBe(true);
    expect(after.remaining).toBe(0);
  });

  it('kunci berbeda tidak saling memengaruhi', () => {
    const limiter = new InMemoryRateLimiter({ now: () => 1_000_000 });

    expect(limiter.consume('conn:a', 1, 60).allowed).toBe(true);
    expect(limiter.consume('conn:a', 1, 60).allowed).toBe(false);
    expect(limiter.consume('conn:b', 1, 60).allowed).toBe(true);
  });

  it('menegakkan batas jumlah kunci dengan menyingkirkan entri tertua', () => {
    let now = 1_000_000;
    const limiter = new InMemoryRateLimiter({ now: () => now, maxKeys: 3 });

    limiter.consume('k1', 5, 60);
    limiter.consume('k2', 5, 60);
    limiter.consume('k3', 5, 60);
    expect(limiter.size()).toBe(3);

    limiter.consume('k4', 5, 60);
    expect(limiter.size()).toBe(3);

    // k1 sudah tersingkir, sehingga hitungan k1 mulai dari awal
    const k1Again = limiter.consume('k1', 5, 60);
    expect(k1Again.remaining).toBe(4);
  });

  it('membersihkan entri kedaluwarsa saat penuh', () => {
    let now = 1_000_000;
    const limiter = new InMemoryRateLimiter({ now: () => now, maxKeys: 2 });

    limiter.consume('old1', 5, 10);
    limiter.consume('old2', 5, 10);
    now += 15_000;

    limiter.consume('new1', 5, 10);
    expect(limiter.size()).toBe(1);
  });

  it('reset menghapus semua entri', () => {
    const limiter = new InMemoryRateLimiter({ now: () => 1_000_000 });
    limiter.consume('conn:1', 1, 60);
    expect(limiter.consume('conn:1', 1, 60).allowed).toBe(false);

    limiter.reset();
    expect(limiter.size()).toBe(0);
    expect(limiter.consume('conn:1', 1, 60).allowed).toBe(true);
  });

  it('parsePositiveIntEnv memakai bawaan untuk nilai tidak valid', () => {
    expect(parsePositiveIntEnv(undefined, 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('', 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('0', 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('-5', 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('abc', 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('1.5', 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('1001', 60, 1000)).toBe(60);
    expect(parsePositiveIntEnv('25', 60, 1000)).toBe(25);
  });
});
