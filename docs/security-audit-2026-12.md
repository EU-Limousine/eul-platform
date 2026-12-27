# Security audit 2 December 2026: remediation tracker

Source: *Security & Code Audit, eul-platform*, develop @ 447aaf5 (confidential PDF, not in the repo).
Status: ✅ fixed · 🟡 decision needed · ⏳ planned (batch) · ➖ accepted / not applicable

## Batch 1: exposure and trust (this change)

| ID | Finding | Status | What changed |
|---|---|---|---|
| H1 / I2 | Fake payments + always-pass bot check on a public API; email relay | ✅ | Production refuses fake payments, `PRELAUNCH_MODE` and the Turnstile test secret (`DEPLOY_ENV=production` in the API **and** a hard stop in `deploy.sh`), so production cannot go public before real payments. Staging sends system emails only to `MAIL_ALLOWLIST` (default `@eulimousine.com`); everything else is logged as `SUPPRESSED`. |
| W1 | Booking flow sends no Turnstile token | ✅ | One Turnstile widget for the whole booking flow (`bot-check.tsx`); a fresh token is sent with every quote and checkout call. |
| I1 | Any branch can get production deploy credentials | ✅ | Workload Identity accepts only jobs in this project's GitHub environment; production also requires `refs/heads/main`. **Needs `tf.sh apply` on staging and production.** |
| W2 | No security headers / CSP on the website | ✅ | CSP, `X-Frame-Options: DENY`, nosniff, Referrer-Policy, Permissions-Policy, HSTS (production build). |
| W3 | Payment redirect followed unchecked | ✅ | Only the API origin (test page) or known provider hosts. |
| W4 | Staging indexable | ✅ | robots.txt disallows everything and `X-Robots-Tag: noindex` when `SITE_URL` is not the real domain. |
| D2 | mailto parameter injection | ✅ | Addresses encoded in the dashboard; public forms refuse `? & = # %` in emails. |
| D3 | Logout keeps cached data / silent re-login | ✅ | Query cache cleared on logout; a logged-out tab never refreshes silently. |
| I11 | Staging e2e mails bounce at @example.com | ✅ | Suppressed by `MAIL_ALLOWLIST`. |
| Low | docker-compose services on 0.0.0.0 | ✅ | Bound to 127.0.0.1. |
| M4 | Guest checkout overwrites the customer's name/phone | ✅ | The customer row is never updated by a checkout; each booking stores the name and phone typed for it (`contact_name`, `contact_phone`). |
| I4 | Release gate can be forged from a PR; 0 reviewers | 🟡 | Needs a second GitHub person to approve releases (CODEOWNERS on `.github/` + 1 review on `main`). Decide who. |
| I5 | Untested merge result can ship | ➖ | Releases come from `develop` only; hotfixes are synced back automatically. "Require up to date" would block every release PR (main's merge commit is never in develop). |

## Batch 2: before real payments (together with the payment module, D-01)

H2 (server-side coordinates from place IDs + service area, L6), H3 (orphan payments, NEEDS_REVIEW, 5xx on unknown payment),
H4 (one pending checkout per quote), M10 (reject late payments), W-F1 (clear stale quote on edit),
M9 (only confirmed prices), I3 / M1 / M8 (Redis STANDARD_HA + persistence + TLS or an outbox; no double email), F4 (translated API errors), L4, L9.

## Batch 3: soon after

D1 / M3 / D4 (cross-tab refresh lock, server grace window, log out only on 401/403), M2 (revoke access promptly),
M5 / M6 (Redis-backed rate limiting, bot check on Places), M7 (overlapping assignments), I6 / I7 (partial deploy, promote images),
I10 (monitoring and alerts), F2 / F5 / F6 / F7 / F8 / F9, B1–B3, D5, L1–L3, L7, L8.

## Hygiene

ESLint (lint is a no-op today), `npm audit fix` (non-breaking only, never `--force`), commit the Terraform lock file,
Prisma migration drift check and Docker build in CI, tests for auth / checkout / assignment, CLAUDE.md in the repo,
pin GitHub Actions to SHAs, non-root nginx, slimmer API image, deployer `cloudsql.viewer` in production.
F3 (legal pages untranslated) waits for the lawyer.

## GDPR follow-up (same day)

| Gap | Status | What changed |
|---|---|---|
| No export / erasure of personal data (Art. 15, 17, 20) | ✅ | Dashboard **Privacy requests** screen + `POST /privacy/export` (`data.export`) and `POST /privacy/erase` (`customers.erase`, Admin / Super Admin). Erasure anonymises; bookkeeping fields stay. Audited without personal data. |
| No retention policy; audit log keeps copies | ✅ | Nightly retention job in the worker (periods in env, decision D-26). Erasure scrubs the customer's email and phone from audit before/after. |
| Customer data changeable by anyone knowing the email (M4) | ✅ | See M4 above. |
| Privacy policy and terms only in English (F3) | 🟡 | Lawyer: final texts in Danish (and the other languages). |
| DPAs, Art. 30 record, breach procedure | 🟡 | Management: checklist and draft record in `docs/gdpr.md`. |
| PCI-DSS | ➖ | Not in scope until D-01; the provider's hosted checkout keeps card data off our servers. |

## Forms and CSRF (27 December 2026)

Website forms checked: booking (journey, details), contact / business / events form, guided chat, home quick booking.

- **Field limits on the website** (`apps/website/src/lib/input-rules.ts`), the same as the API's DTOs:
  name 120, email 200, phone 20, company 160, booking reference 14, flight 8, message 4000, notes 1000,
  address search 120. Typing is cleaned as you go: phone keeps digits, spaces, ( ) - and one leading +;
  email drops spaces; names drop control characters and `<` `>`; flight number and reference are upper case,
  letters and digits only. Long texts show a "used / max" counter. The API validates everything again
  (whitelist, unknown fields refused, 422 with field errors), so the website rules are for the visitor.
- **CSRF** (`apps/api/src/common/csrf.ts`, all requests):
  1. Requests with a body must be JSON, otherwise 415. A cross-site HTML form cannot send JSON without
     a CORS preflight, and CORS only allows our own origins. Bodiless POSTs are allowed.
  2. `/auth/*` (the staff refresh cookie): a browser request whose `Origin` is not one of `CORS_ORIGINS`
     gets 403. Requests without `Origin` come from non-browser clients and carry no ambient cookies.
  Already in place: refresh cookie `HttpOnly; Secure; SameSite=Lax; Path=/auth`, access token in memory
  only, public forms use no cookies, Turnstile + rate limits + honeypot on public forms.
  No CSRF token is added: with no cookie-based session on the public site and JSON-only requests, a token
  would protect nothing more.
- Tests: `apps/api/src/common/csrf.spec.ts`, `e2e/tests/forms-security.spec.ts`.
