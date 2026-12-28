import type { NextFunction, Request, Response } from 'express';

/**
 * Cross-site request forgery (CSRF) protection, on top of CORS, SameSite=Lax cookies and Turnstile.
 *
 * 1. Requests that send data must send JSON. A page on another website can only send JSON to us
 *    after the browser asks us first (CORS preflight), and CORS only answers our own origins. A plain
 *    HTML form (urlencoded, multipart, text/plain) would skip that question, so it is refused.
 *    Bodiless POSTs (the fake payment page's buttons) carry no data and are allowed.
 * 2. The login cookies live on /auth (staff) and /portal/auth (company portal). A browser always sends an Origin header with a POST;
 *    if it is not one of our origins, the request is refused. Requests without Origin come from
 *    non-browser clients (curl, the future driver app), which cannot be tricked into sending cookies.
 */

const WITH_BODY = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function hasBody(req: Pick<Request, 'headers'>): boolean {
  const length = Number(req.headers['content-length'] ?? 0);
  return length > 0 || req.headers['transfer-encoding'] !== undefined;
}

export function isJson(contentType: string | undefined): boolean {
  if (!contentType) return false;
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  return type === 'application/json' || (type.startsWith('application/') && type.endsWith('+json'));
}

export function csrfProtection(allowedOrigins: readonly string[]) {
  const allowed = new Set(allowedOrigins.map((o) => o.replace(/\/$/, '')));
  return (req: Request, res: Response, next: NextFunction): void => {
    if (WITH_BODY.has(req.method) && hasBody(req) && !isJson(req.headers['content-type'])) {
      res.status(415).json({ code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Send the request body as JSON.' });
      return;
    }
    const origin = req.headers.origin;
    const cookiePath = req.path.startsWith('/auth/') || req.path.startsWith('/portal/auth/');
    if (cookiePath && req.method !== 'GET' && origin && !allowed.has(origin)) {
      res.status(403).json({ code: 'FORBIDDEN_ORIGIN', message: 'This request is not allowed from this website.' });
      return;
    }
    next();
  };
}
