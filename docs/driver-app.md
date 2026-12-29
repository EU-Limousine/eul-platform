# Driver app (PWA)

Decided 29 Dec 2026: the driver app is a **web app (PWA)** at `driver.eulimousine.com`, not the Expo app in CLAUDE.md.
Drivers open a link, log in with a one-time email code and add the app to their home screen. No app store is needed,
so Android and iPhone work from day one (iPhone: iOS 16.4 or newer, added from Safari, for push).

## Phases

| Phase | What | Status |
|---|---|---|
| 1 | Login by email code, stay signed in, on/off duty, add-to-home-screen help | step 55 |
| 2 | Web Push (VAPID) from the worker, generic texts only | step 56 |
| 3 | Offers (accept / decline with countdown), my rides, trip steps | step 57 |
| 4 | Automatic dispatch: eligible drivers, one offer each, first accept wins (locked), expiry jobs, NEEDS_ATTENTION (docs/dispatch.md) | step 57 |
| 5 | Dashboard: offer status per booking, needs-attention alerts (docs/dispatch.md) | step 58 |
| 6 | Cloud Run service `eul-driver`, `driver.` DNS record in Cloudflare, VAPID secrets, CORS | step 59 |
| 7 | Tests on real Android and iPhone phones | |

## Login (phase 1)

1. `POST /auth/driver/code { email }` → always `204`. Only an active user with the DRIVER role and an active driver
   profile gets an email. One code per minute per driver; a new code replaces the old ones.
2. The code: 6 digits, valid 10 minutes, 5 tries, works once. Only a SHA-256 hash (mixed with the user id) is stored
   in `driver_login_codes`.
3. `POST /auth/driver/verify { email, code }` → the same access token + `eul_rt` refresh cookie as a password login.
   A driver who opens the app at least once every 14 days (`REFRESH_TTL_DAYS`) stays signed in.
4. Rate limits: 5 code requests and 10 tries per minute per IP. `/auth/*` refuses foreign origins (CSRF).

Drivers still have a password in the database (the dashboard form asks for one); the driver app never uses it.

## Driver endpoints

The driver is always taken from the token, never from a parameter, so a driver can only see their own data.

- `GET /driver/me`: name, email, driver type, on duty, vehicle, partner company.
- `POST /driver/duty { onDuty }`: on duty = `drivers.is_available`. Only on-duty drivers will get offers (phase 4).
  Written to the audit log (`driver.duty.on` / `driver.duty.off`).

## Push notifications (phase 2)

- Keys: one VAPID key pair (`npx web-push generate-vapid-keys`). `VAPID_PUBLIC_KEY` on API and worker,
  `VAPID_PRIVATE_KEY` only on the worker (Secret Manager in the cloud), `VAPID_SUBJECT` = `mailto:` address.
  No keys = push switched off: the app says so, the worker logs `SUPPRESSED`.
- `GET /push/public-key` (public), `POST /push/subscriptions`, `DELETE /push/subscriptions` (own device only),
  `POST /push/test` (3 per minute). Only drivers may save `app: "driver"` subscriptions.
- Only the real push services are accepted as endpoints (Google FCM, Apple, Mozilla, Windows), so the worker
  can never be made to call other URLs.
- Texts are generic (`push-rules.ts`): "New ride available", never names, phones or addresses. An offer push
  lives only as long as the offer (`TTL`), and the same tag replaces an older notification.
- The worker sends to every device of the user, removes devices the push service has dropped (404/410), and writes
  one `notification_logs` row per push (`WEB_PUSH`, recipient `user:<id>`).
- Push only signals: the open app reloads its data when a push arrives. Logout removes this phone's subscription.
- iPhone: push only works once the app is on the home screen (iOS 16.4+). The app explains this.

## The app

`apps/driver`: Vite + React, same tokens and fonts as the dashboard, dark theme for night driving, English first.
`public/sw.js` makes it installable and shows an offline page; it never caches API answers or passenger data.
Local: `npx turbo run dev --filter=@eul/driver` → http://localhost:5174 (add it to `CORS_ORIGINS` in `.env`).

On staging the mail allowlist only sends to `@eulimousine.com`, so test drivers there need such an address.

## Hosting (phase 6)

| | Staging | Production |
|---|---|---|
| Address | `https://driver-staging.eulimousine.com` | `https://driver.eulimousine.com` |
| Cloud Run | `eul-driver` (nginx, like the dashboard; API URL written at start) | same |
| Certificate | `eul-cert-driver`, separate from `eul-cert` so adding it never re-issues the main one | same |
| Push keys | Secret Manager `vapid-public-key` (API + worker), `vapid-private-key` (worker only) | same, its own pair |

Setting up an environment (once, in order):

1. `EUL_ENV=<env> bash infrastructure/terraform/tf.sh apply`: driver route, certificate, the two push secrets, and
   `secretmanager.viewer` for the deployer (it checks which secrets have a value; it never reads them).
2. `EUL_ENV=<env> bash infrastructure/gcp/secrets.sh`: makes the push key pair (only the missing ones; nothing else changes).
3. Cloudflare → DNS: the new A record from `tf.sh output dns_records` (`driver` or `driver-staging`), **DNS only**
   (grey cloud). The certificate becomes ACTIVE 15–60 minutes later (`tf.sh output certificate_check`).
4. Deploy (merge to `develop` for staging, `develop → main` for production). `deploy.sh` mounts the push keys
   when they exist and adds the driver address to `CORS_ORIGINS`.

Until the address works, the smoke test skips the driver checks with a "!" line instead of failing the release.
Replacing the push key pair later means every driver turns notifications on again.
