import { describe, expect, it } from 'vitest';
import { parseAllowedOrigins, parseTrustProxy, securityHeaders } from './http-settings.js';

describe('http-settings', () => {
  it('parseTrustProxy hanya menerima angka 1 sampai 10', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('0')).toBe(false);
    expect(parseTrustProxy('abc')).toBe(false);
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('11')).toBe(false);
  });

  it('parseAllowedOrigins memisah koma dan membuang garis miring akhir', () => {
    expect(parseAllowedOrigins('https://a.app/, http://localhost:5173', 'x')).toEqual([
      'https://a.app',
      'http://localhost:5173',
    ]);
    expect(parseAllowedOrigins(undefined, 'http://localhost:5173')).toEqual(['http://localhost:5173']);
  });

  it('HSTS hanya di produksi', () => {
    expect(securityHeaders(false)['Strict-Transport-Security']).toBeUndefined();
    expect(securityHeaders(true)['Strict-Transport-Security']).toContain('max-age');
  });
});
