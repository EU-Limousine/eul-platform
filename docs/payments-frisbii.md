# Payments: Flatpay Online on Frisbii

Flatpay's online payments run on Frisbii (formerly Reepay). Code: `apps/api/src/payments/providers/frisbii.provider.ts`.

## Keys (never in chat, email or git)

| Where | API key (`priv_…`) | Webhook secret |
|---|---|---|
| Your PC | `.env` → `FRISBII_API_KEY` (test account) | `.env` → `FRISBII_WEBHOOK_SECRET` (may stay empty: webhooks cannot reach your PC) |
| Staging | Secret Manager `frisbii-api-key` (test account) | Secret Manager `frisbii-webhook-secret` |
| Production | Secret Manager, **live** account key | Secret Manager, live webhook secret (required) |

Frisbii admin: Configurations → Integration and tools → API credentials (the key is shown only once) and
→ Webhooks (URL `https://<api address>/webhooks/payments/frisbii`).

`PAYMENT_PROVIDER=frisbii` switches the API to Frisbii; `fake` uses the built-in test page.

## Automatic tests use the fake provider

The predeploy check starts the apps with `PAYMENT_PROVIDER=fake`, whatever `.env` says. If the apps
were already running with Frisbii, the payment tests are skipped with a message. Frisbii itself is tested
by hand, below.

## Manual test (test account)

1. `.env`: `PAYMENT_PROVIDER=frisbii` and the test key. Start the apps (`npx turbo run dev`).
2. **Normal payment**: book on the website, pay with a Visa test card from Frisbii's "Test cards" help
   page → back on the confirmation page; the booking is in the dashboard, payment Paid.
3. **Cancel**: start a booking, cancel on Frisbii's page → back on the website, no booking.
4. **Surcharge**: pay with a company card or a card from outside Europe from the test-card list. Frisbii
   adds a card fee; the booking must still be created. If the API log shows `Amount mismatch`, the
   surcharge field name differs from `surcharge_fee` (see TODO(verify) in the provider).
5. Afterwards set `PAYMENT_PROVIDER=fake` again before running the predeploy check (or let the check
   start the apps itself).

## Surcharge (Flatpay setting, December 2026)

Flatpay turned on surcharge: the customer pays the card fee. Frisbii adds it only on company cards and
cards issued outside Europe (private EU cards may not be surcharged, betalingsloven § 121). Wallets
(MobilePay, Apple Pay, Google Pay) cannot be surcharged and are therefore off. The API takes the fee off
the charged amount before comparing it with the quote, so a booking is created at the quoted price.
