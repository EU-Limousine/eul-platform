/**
 * Email from the public (website forms). RFC-valid characters like ? & = # % are refused: staff
 * open these addresses in mailto: links, where they could smuggle in bcc/body parameters (audit D2).
 * Plain file (no Nest imports) so unit tests can load it.
 */
export const PUBLIC_EMAIL_PATTERN = /^[^\s?&=#%<>"]+$/;
