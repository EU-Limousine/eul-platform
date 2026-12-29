/**
 * Driver app emails (docs/driver-app.md). The login code is the only content; no ride details.
 * TODO(content): final wording; English for now, like the other staff emails.
 */
const BRAND = 'EU Limousine';

export function renderDriverLoginCode(d: { name: string; code: string }): { subject: string; text: string; html: string } {
  const spaced = `${d.code.slice(0, 3)} ${d.code.slice(3)}`;
  const subject = `${BRAND} driver app: your login code ${spaced}`;
  const text = [
    `Hi ${d.name},`,
    '',
    `Your login code for the ${BRAND} driver app is: ${spaced}`,
    'It works once and expires in 10 minutes.',
    '',
    'If you did not try to log in, ignore this email. Nobody can log in without the code.',
    '',
    BRAND,
  ].join('\n');
  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#0f1f2d;line-height:1.5">
<p>Hi ${esc(d.name)},</p>
<p>Your login code for the ${BRAND} driver app is:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:12px 0">${esc(spaced)}</p>
<p>It works once and expires in 10 minutes.</p>
<p style="color:#5b6b79">If you did not try to log in, ignore this email. Nobody can log in without the code.</p>
<p>${BRAND}</p>
</body></html>`;
  return { subject, text, html };
}
