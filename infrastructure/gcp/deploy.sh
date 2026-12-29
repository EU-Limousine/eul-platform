#!/usr/bin/env bash
# Release: migrate the database, then deploy API, worker, website, dashboard and driver app.
# Every setting lives here, so each run is a full, repeatable deploy (no hidden console changes).
# Called by GitHub Actions after the images are pushed:
#   bash infrastructure/gcp/deploy.sh <image-tag> [--seed]
# --seed also runs the seed job once: first admin + unconfirmed demo vehicle classes (D-09).
set -euo pipefail
source "$(dirname "$0")/config.sh"

TAG="${1:?usage: deploy.sh <image-tag> [--seed]}"
SEED="${2:-}"
BACKEND="${IMAGE_BASE}/backend:${TAG}"
WEB="${IMAGE_BASE}/web:${TAG}"
DASHBOARD="${IMAGE_BASE}/dashboard:${TAG}"
DRIVER="${IMAGE_BASE}/driver:${TAG}"

# Production never runs test-only settings: no fake payments, no pre-launch mode (audit H1/I2).
# The API also refuses them at start (DEPLOY_ENV=production); this stops the release before anything changes.
if [ "$EUL_ENV" = "production" ] && { [ "$PAYMENT_PROVIDER" = "fake" ] || [ "$PRELAUNCH_MODE" = "true" ]; }; then
  echo "Refusing to deploy production with PAYMENT_PROVIDER=${PAYMENT_PROVIDER} / PRELAUNCH_MODE=${PRELAUNCH_MODE}."
  echo "Production is deployed only once a real payment provider is integrated (D-01)."
  exit 1
fi

# Before the load balancer exists the run.app URLs stay public (health checks only).
# Once it exists, only the load balancer may reach the public services.
if gcloud compute url-maps describe "$LB_NAME" --global >/dev/null 2>&1; then
  INGRESS="internal-and-cloud-load-balancing"
else
  INGRESS="all"
fi
ok "ingress for public services: $INGRESS"

CORS_ORIGINS="https://${WEB_HOST},https://${APP_HOST},https://${DRIVER_HOST}"
[ "$WWW_REDIRECT" = "true" ] && CORS_ORIGINS="${CORS_ORIGINS},https://www.${WEB_HOST}"

VPC_FLAGS=(--network="$VPC" --subnet="$SUBNET" --vpc-egress=private-ranges-only)
SQL_FLAGS=(--set-cloudsql-instances="$SQL_CONNECTION")

# A sleeping staging database (staging-sleep.sh) is started first; a deploy always wakes staging.
if [ "$(gcloud sql instances describe "$SQL_INSTANCE" --format='value(settings.activationPolicy)')" = "NEVER" ]; then
  log "Starting the database (it was asleep)"
  gcloud sql instances patch "$SQL_INSTANCE" --activation-policy=ALWAYS --quiet
fi

log "1/6 Database migrations (prisma migrate deploy)"
gcloud run jobs deploy eul-migrate \
  --image="$BACKEND" --region="$REGION" \
  --service-account="$(sa sa-migrate)" "${SQL_FLAGS[@]}" \
  --set-secrets=DATABASE_URL=database-url:latest \
  --command=npm --args=run,migrate:deploy,-w,@eul/db \
  --labels="${LABELS},component=migrate" \
  --max-retries=0 --task-timeout=10m --quiet
gcloud run jobs execute eul-migrate --region="$REGION" --wait

if [ "$SEED" = "--seed" ]; then
  log "Seed (first admin, dispatch settings, demo vehicle classes marked unconfirmed)"
  gcloud run jobs deploy eul-seed \
    --image="$BACKEND" --region="$REGION" \
    --service-account="$(sa sa-migrate)" "${SQL_FLAGS[@]}" \
    --set-env-vars="SEED_ADMIN_EMAIL=${SEED_ADMIN_EMAIL:-admin@${BASE_DOMAIN}}" \
    --set-secrets=DATABASE_URL=database-url:latest,SEED_ADMIN_PASSWORD=seed-admin-password:latest \
    --command=npm --args=run,seed,-w,@eul/db \
    --labels="${LABELS},component=seed" \
    --max-retries=0 --task-timeout=10m --quiet
  gcloud run jobs execute eul-seed --region="$REGION" --wait
fi

# Payment secrets: only the active provider's secrets are mounted (the others may not exist).
case "$PAYMENT_PROVIDER" in
  frisbii) PAYMENT_SECRETS="FRISBII_API_KEY=frisbii-api-key:latest,FRISBII_WEBHOOK_SECRET=frisbii-webhook-secret:latest" ;;
  fake)    PAYMENT_SECRETS="FAKE_PAYMENT_SECRET=fake-payment-secret:latest" ;;
  *)       echo "Unknown PAYMENT_PROVIDER=${PAYMENT_PROVIDER} (fake or frisbii)"; exit 1 ;;
esac

# Web Push keys (driver app): mounted only once secrets.sh has made them. Without them push is
# switched off and everything else works (the driver app says so).
has() { [ -n "$(gcloud secrets versions list "$1" --filter='state=ENABLED' --limit=1 --format='value(name)' 2>/dev/null)" ]; }
if has vapid-public-key && has vapid-private-key; then
  API_PUSH=",VAPID_PUBLIC_KEY=vapid-public-key:latest"
  WORKER_PUSH=",VAPID_PUBLIC_KEY=vapid-public-key:latest,VAPID_PRIVATE_KEY=vapid-private-key:latest"
  ok "push notifications: on"
else
  API_PUSH=""; WORKER_PUSH=""
  echo "  ! push notifications: off (run: EUL_ENV=${EUL_ENV} bash infrastructure/gcp/secrets.sh)"
fi

log "2/6 API (eul-api)"
gcloud run deploy eul-api \
  --image="$BACKEND" --region="$REGION" \
  --service-account="$(sa sa-api)" "${SQL_FLAGS[@]}" "${VPC_FLAGS[@]}" \
  --cpu=1 --memory=1Gi --min-instances="$API_MIN_INSTANCES" --max-instances=5 \
  --concurrency=80 --timeout=3600 --session-affinity --cpu-boost \
  --ingress="$INGRESS" --allow-unauthenticated --labels="${LABELS},component=api" \
  --set-env-vars="^|^NODE_ENV=production|DEPLOY_ENV=${EUL_ENV}|TZ=UTC|DB_POOL_MAX=5\
|CORS_ORIGINS=${CORS_ORIGINS}\
|API_PUBLIC_URL=https://${API_HOST}|WEBSITE_URL=https://${WEB_HOST}\
|PAYMENT_PROVIDER=${PAYMENT_PROVIDER}|PRELAUNCH_MODE=${PRELAUNCH_MODE}\
|DEFAULT_CURRENCY=${DEFAULT_CURRENCY}|ENQUIRY_EMAIL=${ENQUIRY_EMAIL}" \
  --set-secrets=DATABASE_URL=database-url:latest,REDIS_URL=redis-url:latest,JWT_ACCESS_SECRET=jwt-access-secret:latest,TURNSTILE_SECRET=turnstile-secret:latest,GOOGLE_MAPS_SERVER_KEY=google-maps-server-key:latest,${PAYMENT_SECRETS}${API_PUSH} \
  --quiet

log "3/6 Worker (eul-worker): always on, private"
# CPU always allocated and exactly one instance: BullMQ must keep running delayed jobs between requests.
gcloud run deploy eul-worker \
  --image="$BACKEND" --region="$REGION" \
  --command=node --args=apps/worker/dist/main.js \
  --service-account="$(sa sa-worker)" "${SQL_FLAGS[@]}" "${VPC_FLAGS[@]}" \
  --cpu=1 --memory=512Mi --min-instances="${WORKER_INSTANCES:-1}" --max-instances=1 --no-cpu-throttling \
  --ingress=internal --no-allow-unauthenticated --labels="${LABELS},component=worker" \
  --set-env-vars="^|^NODE_ENV=production|TZ=UTC|DB_POOL_MAX=3|SMTP_HOST=${SMTP_HOST}|SMTP_PORT=${SMTP_PORT}|SMTP_USER=${SMTP_USER}|MAIL_FROM=${MAIL_FROM}|MAIL_ALLOWLIST=${MAIL_ALLOWLIST}|VAPID_SUBJECT=${VAPID_SUBJECT}" \
  --set-secrets=DATABASE_URL=database-url:latest,REDIS_URL=redis-url:latest,SMTP_PASS=smtp-pass:latest${WORKER_PUSH} \
  --quiet

log "4/6 Website (eul-web)"
gcloud run deploy eul-web \
  --image="$WEB" --region="$REGION" \
  --service-account="$(sa sa-web)" \
  --cpu=1 --memory=512Mi --min-instances="$WEB_MIN_INSTANCES" --max-instances=5 \
  --concurrency=80 --cpu-boost \
  --ingress="$INGRESS" --allow-unauthenticated --labels="${LABELS},component=website" \
  --set-env-vars="SITE_URL=https://${WEB_HOST}" \
  --quiet

log "5/6 Dashboard (eul-dashboard, nginx)"
gcloud run deploy eul-dashboard \
  --image="$DASHBOARD" --region="$REGION" \
  --service-account="$(sa sa-web)" \
  --cpu=1 --memory=256Mi --min-instances=0 --max-instances=3 \
  --ingress="$INGRESS" --allow-unauthenticated --labels="${LABELS},component=dashboard" \
  --set-env-vars="API_URL=https://${API_HOST}" \
  --quiet

log "6/6 Driver app (eul-driver, nginx)"
gcloud run deploy eul-driver \
  --image="$DRIVER" --region="$REGION" \
  --service-account="$(sa sa-web)" \
  --cpu=1 --memory=256Mi --min-instances=0 --max-instances=3 \
  --ingress="$INGRESS" --allow-unauthenticated --labels="${LABELS},component=driver" \
  --set-env-vars="API_URL=https://${API_HOST}" \
  --quiet

# After a rollback, traffic is pinned to an older revision; send it to this release again.
for S in eul-api eul-worker eul-web eul-dashboard eul-driver; do
  gcloud run services update-traffic "$S" --region="$REGION" --to-latest --quiet >/dev/null
done

log "Released ${TAG}"
for S in eul-api eul-web eul-dashboard eul-driver; do
  printf '  %-14s %s\n' "$S" "$(gcloud run services describe "$S" --region="$REGION" --format='value(status.url)')"
done
