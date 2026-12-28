/** Pengaturan HTTP yang bisa diuji tanpa menjalankan server. */

/** TRUST_PROXY: jumlah proxy di depan server (misalnya 1 di Render/Railway). Kosong atau 0 = tidak percaya header proxy. */
export function parseTrustProxy(raw: unknown): number | false {
  if (raw === undefined || raw === null || raw === '') return false;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 10) return false;
  return value;
}

/** APP_URL boleh berisi beberapa alamat dipisah koma, misalnya alamat Vercel dan alamat lokal. */
export function parseAllowedOrigins(raw: unknown, fallback: string): string[] {
  const text = typeof raw === 'string' && raw.trim() ? raw : fallback;
  return text
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => item.length > 0);
}

export function securityHeaders(isProduction: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-site',
  };
  if (isProduction) headers['Strict-Transport-Security'] = 'max-age=15552000; includeSubDomains';
  return headers;
}
