-- Company portal login (docs/business-accounts.md, slice 4).

ALTER TABLE "customers" ADD COLUMN "password_hash" TEXT,
ADD COLUMN "portal_invited_at" TIMESTAMPTZ,
ADD COLUMN "portal_activated_at" TIMESTAMPTZ,
ADD COLUMN "portal_disabled_at" TIMESTAMPTZ,
ADD COLUMN "last_login_at" TIMESTAMPTZ;

CREATE TYPE "PortalTokenPurpose" AS ENUM ('INVITE', 'RESET');

CREATE TABLE "portal_tokens" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "purpose" "PortalTokenPurpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "portal_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "portal_tokens_token_hash_key" ON "portal_tokens"("token_hash");
CREATE INDEX "portal_tokens_customer_id_purpose_idx" ON "portal_tokens"("customer_id", "purpose");
ALTER TABLE "portal_tokens" ADD CONSTRAINT "portal_tokens_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "portal_refresh_tokens" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "used_at" TIMESTAMPTZ,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "portal_refresh_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "portal_refresh_tokens_token_hash_key" ON "portal_refresh_tokens"("token_hash");
CREATE INDEX "portal_refresh_tokens_family_id_idx" ON "portal_refresh_tokens"("family_id");
CREATE INDEX "portal_refresh_tokens_customer_id_idx" ON "portal_refresh_tokens"("customer_id");
ALTER TABLE "portal_refresh_tokens" ADD CONSTRAINT "portal_refresh_tokens_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
