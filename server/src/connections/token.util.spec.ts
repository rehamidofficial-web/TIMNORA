import { describe, expect, it } from 'vitest';
import {
  EXPECTED_RAW_TOKEN_LENGTH,
  WEBHOOK_TOKEN_PREFIX,
  WEBHOOK_TOKEN_PREFIX_LENGTH,
  generateWebhookToken,
  hashWebhookToken,
  isValidWebhookTokenFormat,
  verifyWebhookTokenHash,
} from './token.util.js';

describe('Webhook token utilities', () => {
  it('generates unique 256-bit tokens with tmn_ prefix, 12-char prefix, and 64-char sha256 hex hash', () => {
    const a = generateWebhookToken();
    const b = generateWebhookToken();

    expect(a.rawToken.startsWith(WEBHOOK_TOKEN_PREFIX)).toBe(true);
    expect(a.rawToken.length).toBe(EXPECTED_RAW_TOKEN_LENGTH);
    expect(a.tokenPrefix).toBe(a.rawToken.slice(0, WEBHOOK_TOKEN_PREFIX_LENGTH));
    expect(a.tokenPrefix.length).toBe(12);
    expect(a.secretHash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.secretHash).toBe(hashWebhookToken(a.rawToken));
    expect(a.secretHash).not.toBe(a.rawToken);

    expect(a.rawToken).not.toBe(b.rawToken);
    expect(a.secretHash).not.toBe(b.secretHash);
  });

  it('verifies valid tokens and rejects modified, malformed, or empty tokens', () => {
    const { rawToken, secretHash } = generateWebhookToken();

    expect(isValidWebhookTokenFormat(rawToken)).toBe(true);
    expect(verifyWebhookTokenHash(rawToken, secretHash)).toBe(true);

    const lastChar = rawToken.at(-1)!;
    const flippedChar = lastChar === 'a' ? 'b' : 'a';
    const oneCharOff = rawToken.slice(0, -1) + flippedChar;

    expect(verifyWebhookTokenHash(oneCharOff, secretHash)).toBe(false);
    expect(verifyWebhookTokenHash('invalid-format', secretHash)).toBe(false);
    expect(verifyWebhookTokenHash('', secretHash)).toBe(false);
    expect(verifyWebhookTokenHash(rawToken, '0'.repeat(64))).toBe(false);
  });
});
