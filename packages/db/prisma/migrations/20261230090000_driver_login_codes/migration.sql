-- Driver app login by one-time email code (docs/driver-app.md).

CREATE TABLE "driver_login_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "driver_login_codes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "driver_login_codes_user_id_created_at_idx" ON "driver_login_codes"("user_id", "created_at");
ALTER TABLE "driver_login_codes" ADD CONSTRAINT "driver_login_codes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
