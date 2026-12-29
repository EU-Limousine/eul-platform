import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * Driver app login by one-time email code (docs/driver-app.md). Pure functions, no database.
 * 6 digits, valid 10 minutes, 5 tries per code, one new code per minute per driver.
 */
export const CODE_TTL_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 5;
export const RESEND_AFTER_MS = 60_000;

/** "042913": always 6 digits, from a cryptographic random source. */
export function newLoginCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Only this hash is stored. The user id is mixed in so equal codes of two drivers differ. */
export function hashLoginCode(userId: string, code: string): string {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

/** Typed codes may contain spaces ("042 913"); anything that is not 6 digits never matches. */
export function normaliseCode(input: string): string | null {
  const digits = input.replace(/\s/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}

export function codeMatches(storedHash: string, userId: string, typed: string): boolean {
  const code = normaliseCode(typed);
  if (!code) return false;
  const a = Buffer.from(storedHash, 'hex');
  const b = Buffer.from(hashLoginCode(userId, code), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A code can be used while it is unused, not expired and has tries left. */
export function codeUsable(c: { usedAt: Date | null; expiresAt: Date; attempts: number }, now = new Date()): boolean {
  return c.usedAt === null && c.expiresAt > now && c.attempts < MAX_ATTEMPTS;
}
