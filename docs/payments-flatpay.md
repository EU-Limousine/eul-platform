# Payments with Flatpay Online (Frisbii), D-01

Decision (December 2026): online payments go through **Flatpay**. Flatpay Online runs on **Frisbii**
(formerly Reepay); we use Frisbii's API with the private key Flatpay issues. Money is taken when the
customer pays (**prepay at booking**, `settle: true`) and paid out to the company's Danske Bank account.

## How it works

```text
Website step 4 "Pay" → API POST /public/checkouts
  → Frisbii POST checkout-api.frisbii.com/v1/session/charge (order.handle = our checkout id, settle: true)
  ← payment page URL (checkout.frisbii.com / checkout.reepay.com) → customer pays there (PCI-DSS SAQ A)
Frisbii → customer back to API GET /payments/frisbii/accept?checkout=… (or /cancel)
       → webhook POST /webhooks/payments/frisbii  (signed: HMAC-SHA256(secret, timestamp + id))
Both → API asks GET api.frisbii.com/v1/charge/{checkout id}: only Frisbii's answer counts
  → settled + amount = quote → booking + payment + confirmation email (once, even if both arrive)
  → customer redirected to /{lang}/book/confirmation?checkout=…
Refund → POST api.frisbii.com/v1/refund (idempotency key)
```

Code: `apps/api/src/payments/providers/frisbii.provider.ts` (the only file that knows Frisbii),
`apps/api/src/checkouts/frisbii-return.controller.ts` (customer return).

| Setting | Where |
|---|---|
| `PAYMENT_PROVIDER` = `frisbii` or `fake` | GitHub → Settings → Environments → staging / production → Variables |
| `frisbii-api-key` (private key `priv_…`) | Secret Manager, via `secrets.sh` (never chat, email, GitHub) |
| `frisbii-webhook-secret` | Secret Manager, via `frisbii-setup.sh` (reads it from Frisbii) |

Test key on staging, live key on production. Production refuses the fake provider, pre-launch mode
and a missing webhook secret.

## Connect staging (Cloud Shell, once)

```bash
cd ~/eul-platform && git pull
EUL_ENV=staging bash infrastructure/terraform/tf.sh apply                 # creates the two secrets
PAYMENT_PROVIDER=frisbii EUL_ENV=staging bash infrastructure/gcp/secrets.sh   # paste the TEST key (hidden)
EUL_ENV=staging bash infrastructure/gcp/frisbii-setup.sh                  # webhook URL + secret
```

Then GitHub → Environments → **staging** → Variables → `PAYMENT_PROVIDER` = `frisbii`, and
Actions → **Deploy staging** → Run workflow (develop).

## Test on staging

Customer returns and webhooks need a public address, so the full flow is tested on
https://staging.eulimousine.com, not on `localhost`.

1. Book a trip, pay with a Frisbii **test card** (ask Flatpay for their test cards) → confirmation page shows
   the reference; the booking is in the dashboard; the payment shows in Flatpay/Frisbii's portal.
2. A declined test card → "Payment not completed", no booking.
3. Cancel on the payment page → back on the website, no booking; the checkout expires.
4. Refund in the Flatpay/Frisbii portal (the dashboard refund button comes with batch 2).
5. Back to the test payment page any time: `PAYMENT_PROVIDER=fake`, redeploy.

## Go live

1. Flatpay sends the **live** key; legal pages are final.
2. Same three Cloud Shell commands with `EUL_ENV=production` (live key).
3. GitHub → Environments → **production** → `PAYMENT_PROVIDER` = `frisbii`.
4. Release PR `develop → main` (Verify staging runs the e2e tests), merge with a merge commit.
5. One small real payment with a company card, then refund it.

## Questions still open with Flatpay

- Payment methods on our account: Dankort, Visa/Dankort, MobilePay, Apple Pay, Google Pay.
- Do all of them settle instantly? (`authorized` without `settled` is logged and left for a person.)
- Online fee and payout schedule; their DPA covering Frisbii (`docs/gdpr.md`).
