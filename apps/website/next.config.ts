import path from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const dev = process.env.NODE_ENV !== 'production';
const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080').origin;
const TURNSTILE = 'https://challenges.cloudflare.com';

/**
 * Security headers on every page (audit W2). Pages are static (SSG), so Next's inline bootstrap
 * scripts need 'unsafe-inline' (nonces would force dynamic rendering); the policy still blocks
 * framing (clickjacking of the Pay button), foreign scripts, plugins, and calls to unknown hosts.
 * Dev adds what hot reload needs.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin} ${TURNSTILE}${dev ? ' ws: wss:' : ''}`,
  `frame-src ${TURNSTILE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]),
  // Staging and previews are never indexed (audit W4); robots.txt says the same.
  ...((process.env.SITE_URL ?? 'https://eulimousine.com').replace(/\/$/, '') === 'https://eulimousine.com'
    ? []
    : [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]),
];

const nextConfig: NextConfig = {
  output: 'standalone',
  // Monorepo: trace files from the repo root so the standalone build includes workspace packages.
  // (Next runs with apps/website as the working directory.)
  outputFileTracingRoot: path.resolve(process.cwd(), '../../'),
  transpilePackages: ['@eul/i18n', '@eul/ui'],
  poweredByHeader: false,
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
