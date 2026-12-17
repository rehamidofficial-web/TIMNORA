import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const WEBHOOK_TOKEN_PREFIX = 'tmn_';
export const WEBHOOK_TOKEN_RANDOM_BYTES = 32;
export const WEBHOOK_TOKEN_PREFIX_LENGTH = 12; // "tmn_" (4) + 8 char pertama bagian acak
const EXPECTED_RANDOM_B64URL_LEN = 43; // 32 bytes in base64url without padding
export const EXPECTED_RAW_TOKEN_LENGTH = WEBHOOK_TOKEN_PREFIX.length + EXPECTED_RANDOM_B64URL_LEN; // 47

export function generateWebhookToken(): {
  rawToken: string;
  tokenPrefix: string;
  secretHash: string;
} {
  const randomPart = randomBytes(WEBHOOK_TOKEN_RANDOM_BYTES).toString('base64url');
  const rawToken = `${WEBHOOK_TOKEN_PREFIX}${randomPart}`;
  const tokenPrefix = extractTokenPrefix(rawToken);
  const secretHash = hashWebhookToken(rawToken);
  return { rawToken, tokenPrefix, secretHash };
}

export function extractTokenPrefix(rawToken: string): string {
  return rawToken.slice(0, WEBHOOK_TOKEN_PREFIX_LENGTH);
}

export function hashWebhookToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function isValidWebhookTokenFormat(rawToken: unknown): rawToken is string {
  if (typeof rawToken !== 'string') return false;
  if (!rawToken.startsWith(WEBHOOK_TOKEN_PREFIX)) return false;
  if (rawToken.length !== EXPECTED_RAW_TOKEN_LENGTH) return false;
  const randomPart = rawToken.slice(WEBHOOK_TOKEN_PREFIX.length);
  return /^[A-Za-z0-9_-]+$/.test(randomPart);
}

export function verifyWebhookTokenHash(rawToken: string, expectedHashHex: string): boolean {
  if (!isValidWebhookTokenFormat(rawToken)) return false;
  if (typeof expectedHashHex !== 'string' || !/^[0-9a-f]{64}$/i.test(expectedHashHex)) {
    return false;
  }
  const actualBuf = Buffer.from(hashWebhookToken(rawToken), 'hex');
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}
