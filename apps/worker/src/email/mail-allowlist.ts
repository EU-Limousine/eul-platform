/**
 * Staging only: system emails go out only to recipients on MAIL_ALLOWLIST
 * (comma-separated full addresses or "@domain" entries). Empty = everyone (production).
 * Stops the public test site from sending "booking paid" emails to strangers (audit H1).
 */
export function mailAllowed(to: string, allowlist = process.env.MAIL_ALLOWLIST ?? ''): boolean {
  const entries = allowlist
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (entries.length === 0) return true;
  const address = to.trim().toLowerCase();
  return entries.some((e) => (e.startsWith('@') ? address.endsWith(e) : address === e));
}
