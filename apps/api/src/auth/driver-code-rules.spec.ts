import { codeMatches, codeUsable, hashLoginCode, MAX_ATTEMPTS, newLoginCode, normaliseCode } from './driver-code-rules';

describe('driver login codes', () => {
  it('are always 6 digits', () => {
    for (let i = 0; i < 200; i++) expect(newLoginCode()).toMatch(/^\d{6}$/);
  });

  it('match only the right code for the right driver', () => {
    const hash = hashLoginCode('driver-1', '042913');
    expect(codeMatches(hash, 'driver-1', '042913')).toBe(true);
    expect(codeMatches(hash, 'driver-1', '042 913')).toBe(true); // spaces are fine
    expect(codeMatches(hash, 'driver-1', '042914')).toBe(false);
    expect(codeMatches(hash, 'driver-2', '042913')).toBe(false); // another driver's code
    expect(codeMatches(hash, 'driver-1', '42913')).toBe(false);
    expect(codeMatches(hash, 'driver-1', 'abcdef')).toBe(false);
  });

  it('normalises typed input', () => {
    expect(normaliseCode(' 123 456 ')).toBe('123456');
    expect(normaliseCode('12345')).toBeNull();
  });

  it('stop working when used, expired or after too many tries', () => {
    const now = new Date('2027-01-04T10:00:00Z');
    const fresh = { usedAt: null, expiresAt: new Date('2027-01-04T10:05:00Z'), attempts: 0 };
    expect(codeUsable(fresh, now)).toBe(true);
    expect(codeUsable({ ...fresh, usedAt: now }, now)).toBe(false);
    expect(codeUsable({ ...fresh, expiresAt: now }, now)).toBe(false);
    expect(codeUsable({ ...fresh, attempts: MAX_ATTEMPTS }, now)).toBe(false);
  });
});
