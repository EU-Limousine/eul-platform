import { createHash, randomBytes } from 'node:crypto';

/**
 * Company portal rules (docs/business-accounts.md, slice 4). Pure functions, no database.
 */

export const PASSWORD_MIN = 12; // same as staff accounts
export const PASSWORD_MAX = 200;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // invite links: 7 days
export const RESET_TTL_MS = 60 * 60 * 1000; // password reset links: 1 hour

/** What is wrong with a new password, or null when it is fine. */
export function passwordProblem(password: string, email: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (password.trim() !== password) return 'Do not start or end the password with a space.';
  const lower = password.toLowerCase();
  const local = email.toLowerCase().split('@')[0] ?? '';
  if (lower === email.toLowerCase() || (local.length >= 4 && lower.includes(local))) return 'Do not use your email address in the password.';
  if (new Set(password).size < 4) return 'Use a less repetitive password.';
  return null;
}

/** A one-time link token (shown once, in the email) and the hash we store. */
export function newLinkToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export const hashToken = (raw: string): string => createHash('sha256').update(raw).digest('hex');

export type PortalLinkPurpose = 'invite' | 'reset';

/**
 * Link in the email. The token is in the #fragment, so it never reaches a server log or a Referer header.
 */
export function portalLink(websiteUrl: string, language: string, purpose: PortalLinkPurpose, token: string): string {
  const lang = /^(en|da|de|fr|es|it|rm)$/.test(language) ? language : 'en';
  return `${websiteUrl.replace(/\/$/, '')}/${lang}/portal/set-password#${purpose}=${token}`;
}

export type PortalStatus = 'NOT_INVITED' | 'INVITED' | 'ACTIVE' | 'DISABLED';

/** Where a booker stands in the portal. */
export function portalStatus(c: { portalInvitedAt: Date | null; portalActivatedAt: Date | null; portalDisabledAt: Date | null }): PortalStatus {
  if (c.portalDisabledAt) return 'DISABLED';
  if (c.portalActivatedAt) return 'ACTIVE';
  if (c.portalInvitedAt) return 'INVITED';
  return 'NOT_INVITED';
}
