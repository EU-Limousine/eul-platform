#!/usr/bin/env bash
# Connects Frisbii (Flatpay Online) to our API, for one environment. Run in Cloud Shell AFTER
# secrets.sh has stored frisbii-api-key:
#   EUL_ENV=staging    bash infrastructure/gcp/frisbii-setup.sh
#   EUL_ENV=production bash infrastructure/gcp/frisbii-setup.sh
# 1. Sets Frisbii's webhook URL to https://<api host>/webhooks/payments/frisbii (replaces existing URLs).
# 2. Reads Frisbii's webhook secret and stores it in Secret Manager as frisbii-webhook-secret.
# The API key is read from Secret Manager and never printed.
set -euo pipefail
cd "$(dirname "$0")"
source ./config.sh

KEY="$(gcloud secrets versions access latest --secret=frisbii-api-key --project="$PROJECT_ID")"
[[ "$KEY" == priv_* ]] || { echo "frisbii-api-key is missing or not a private key (priv_…). Run secrets.sh first."; exit 1; }
API="https://api.frisbii.com/v1"
HOOK="https://${API_HOST}/webhooks/payments/frisbii"
EVENTS='["invoice_authorized","invoice_settled","invoice_failed","invoice_cancelled","invoice_refund","invoice_refund_failed"]'

echo "Setting the Frisbii webhook URL for ${EUL_ENV}: ${HOOK}"
curl -fsS -X PUT "$API/account/webhook_settings" -u "${KEY}:" \
  -H 'Content-Type: application/json' -H 'Accept: application/json' \
  --data "{\"urls\":[\"${HOOK}\"],\"disabled\":false,\"event_types\":${EVENTS}}" >/dev/null
echo "  ✓ webhook URL set"

SECRET="$(curl -fsS "$API/account/webhook_settings" -u "${KEY}:" -H 'Accept: application/json' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin).get("secret") or "")')"
if [ -z "$SECRET" ]; then
  echo "Frisbii did not return a webhook secret. Ask Flatpay for it, then store it with:"
  echo "  read -rs S && printf %s \"\$S\" | gcloud secrets versions add frisbii-webhook-secret --data-file=- --project=${PROJECT_ID}"
  exit 1
fi
printf %s "$SECRET" | gcloud secrets versions add frisbii-webhook-secret --data-file=- --project="$PROJECT_ID" >/dev/null
echo "  ✓ frisbii-webhook-secret stored"
echo "Next: GitHub → Settings → Environments → ${EUL_ENV} → Variables: PAYMENT_PROVIDER=frisbii, then deploy."
