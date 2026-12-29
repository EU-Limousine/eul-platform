# EU Limousine — release settings, sourced by deploy.sh, secrets.sh, smoke.sh, rollback.sh,
# staging-sleep.sh and backup-restore-test.sh. The infrastructure itself is Terraform
# (infrastructure/terraform). Names and hosts here MUST match envs/<env>.tfvars there.
# Choose the environment with EUL_ENV (default: staging, so nothing hits production by accident).
# Nothing secret belongs in this file: secret values are added by secrets.sh.

export EUL_ENV="${EUL_ENV:-staging}"
export REGION="europe-west1"
export BASE_DOMAIN="eulimousine.com"

case "$EUL_ENV" in
  production)
    export PROJECT_ID="eu-limo"
    export WEB_HOST="${BASE_DOMAIN}"
    export APP_HOST="app.${BASE_DOMAIN}"
    export API_HOST="api.${BASE_DOMAIN}"
    export DRIVER_HOST="driver.${BASE_DOMAIN}"   # driver app (PWA)
    export WWW_REDIRECT="true"                 # www.eulimousine.com → eulimousine.com
    export API_MIN_INSTANCES="1"               # no cold start for customers
    export WEB_MIN_INSTANCES="1"
    ;;
  staging)
    export PROJECT_ID="eu-limo-staging"
    export WEB_HOST="staging.${BASE_DOMAIN}"
    export APP_HOST="app-staging.${BASE_DOMAIN}"
    export API_HOST="api-staging.${BASE_DOMAIN}"
    export DRIVER_HOST="driver-staging.${BASE_DOMAIN}"
    export WWW_REDIRECT="false"
    export API_MIN_INSTANCES="0"               # scale to zero when nobody tests
    export WEB_MIN_INSTANCES="0"
    ;;
  *) echo "EUL_ENV must be staging or production (got '$EUL_ENV')"; exit 1 ;;
esac

# Payments (D-01: Flatpay Online, which runs on Frisbii). PAYMENT_PROVIDER comes from the GitHub
# environment's Variables (deploy-env.yml) or the shell. Keys are Secret Manager secrets:
# frisbii-api-key (secrets.sh) and frisbii-webhook-secret (frisbii-setup.sh).
#   staging:    fake (test payment page) or frisbii with Flatpay's TEST key
#   production: frisbii with the LIVE key. Production refuses fake payments and pre-launch mode.
case "$EUL_ENV" in
  production) export PRELAUNCH_MODE="${PRELAUNCH_MODE:-false}"; export PAYMENT_PROVIDER="${PAYMENT_PROVIDER:-frisbii}" ;;
  *)          export PRELAUNCH_MODE="${PRELAUNCH_MODE:-true}";  export PAYMENT_PROVIDER="${PAYMENT_PROVIDER:-fake}" ;;
esac

# Staging sends system emails only to these recipients (comma-separated addresses or @domains).
# Anything else is logged as SUPPRESSED, so the public test site can never be used to send
# "booking paid" emails to strangers (audit H1). Add your own address here to receive test mails.
# Empty = no filter (production).
case "$EUL_ENV" in
  staging) export MAIL_ALLOWLIST="${MAIL_ALLOWLIST:-@${BASE_DOMAIN}}" ;;
  *) export MAIL_ALLOWLIST="${MAIL_ALLOWLIST:-}" ;;
esac

export DEFAULT_CURRENCY="EUR"                                # D-05
export HOME_VARIANT="classic"                                # classic | noir
export CONSENT_CATEGORIES=""                                 # empty until an analytics tool is added

# System emails (D-20). Hostinger SMTP; the password is a secret (secrets.sh).
export SMTP_HOST="smtp.hostinger.com"
export SMTP_PORT="465"
export SMTP_USER="booking@${BASE_DOMAIN}"
export MAIL_FROM="EU Limousine <booking@${BASE_DOMAIN}>"
export ENQUIRY_EMAIL="info@${BASE_DOMAIN}"
# Web Push contact (VAPID subject): push services write here if our pushes cause trouble. Keys: secrets.sh.
export VAPID_SUBJECT="mailto:booking@${BASE_DOMAIN}"

# Cost labels on Cloud Run services and jobs (Terraform labels everything else).
export LABELS="app=eulimousine,env=${EUL_ENV}"

# Names (no need to change)
export AR_REPO="eul"
export IMAGE_BASE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${AR_REPO}"
export SQL_INSTANCE="eul-pg"
export SQL_DB="eulimousine"
export SQL_USER="eul_app"
export SQL_CONNECTION="${PROJECT_ID}:${REGION}:${SQL_INSTANCE}"
export REDIS_INSTANCE="eul-redis"
export VPC="eul-vpc"
export SUBNET="eul-run-subnet"
export LB_NAME="eul-lb"
export DOMAIN="${WEB_HOST}"

sa() { echo "$1@${PROJECT_ID}.iam.gserviceaccount.com"; }
log() { printf '\n\033[1;33m▶ [%s] %s\033[0m\n' "$EUL_ENV" "$*"; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }

gcloud config set project "$PROJECT_ID" >/dev/null 2>&1
gcloud config set run/region "$REGION" >/dev/null 2>&1
