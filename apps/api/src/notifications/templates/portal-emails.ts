/**
 * Company portal emails (docs/business-accounts.md, slice 4): the invite and the password reset.
 * The link carries a one-time token; nothing else in the email is secret.
 * TODO(content): final wording and translations for all 7 languages; English is the fallback.
 */

const BRAND = 'EU Limousine';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function render(lines: string[], link: string, button: string): { text: string; html: string } {
  const text = lines.join('\n').replace('{link}', link);
  const body = lines
    .map((line) =>
      line === '{link}'
        ? `<p style="margin:16px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#0a1520;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(button)}</a></p>`
        : line
          ? `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`
          : '<br>',
    )
    .join('');
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#0f1f2d;line-height:1.5">${body}</body></html>`;
  return { text, html };
}

export function renderPortalInvite(d: { name: string; companyName: string; invitedBy: string; link: string }): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = `${BRAND}: your access to the business portal for ${d.companyName}`;
  const lines = [
    `Dear ${d.name},`,
    '',
    `${d.invitedBy} has given you access to the ${BRAND} business portal for ${d.companyName}.`,
    'In the portal you will be able to book rides on your company’s account and see your rides and invoices.',
    '',
    'Choose your password here to activate your access. The link works once and expires in 7 days:',
    '{link}',
    '',
    'If you did not expect this email, you can ignore it.',
    '',
    BRAND,
  ];
  return { subject, ...render(lines, d.link, 'Choose your password') };
}

export function renderPortalReset(d: { name: string; link: string }): { subject: string; text: string; html: string } {
  const subject = `${BRAND}: reset your business portal password`;
  const lines = [
    `Dear ${d.name},`,
    '',
    'We received a request to reset your password for the business portal.',
    'Choose a new password here. The link works once and expires in 1 hour:',
    '{link}',
    '',
    'If you did not ask for this, ignore this email: your password stays the same.',
    '',
    BRAND,
  ];
  return { subject, ...render(lines, d.link, 'Choose a new password') };
}
