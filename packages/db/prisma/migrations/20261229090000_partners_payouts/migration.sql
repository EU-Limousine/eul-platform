-- Partner companies, driver earnings and payout statements (docs/partners-and-payouts.md).

CREATE TYPE "SettlementPeriod" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY');
CREATE TYPE "PayeeType" AS ENUM ('DRIVER', 'PARTNER');
CREATE TYPE "StatementStatus" AS ENUM ('DRAFT', 'PAID');

CREATE TABLE "partners" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cvr" TEXT,
    "contact_name" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "address" TEXT,
    "bank_account" TEXT,
    "commission_bps" INTEGER NOT NULL,
    "settlement_period" "SettlementPeriod" NOT NULL DEFAULT 'WEEKLY',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "partners_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "partners_commission_bps_check" CHECK ("commission_bps" BETWEEN 0 AND 10000)
);

ALTER TABLE "drivers" ADD COLUMN "partner_id" UUID,
ADD COLUMN "commission_bps" INTEGER,
ADD COLUMN "settlement_period" "SettlementPeriod" NOT NULL DEFAULT 'WEEKLY',
ADD COLUMN "bank_account" TEXT,
ADD CONSTRAINT "drivers_commission_bps_check" CHECK ("commission_bps" IS NULL OR "commission_bps" BETWEEN 0 AND 10000);
CREATE INDEX "drivers_partner_id_idx" ON "drivers"("partner_id");
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "vehicles" ADD COLUMN "partner_id" UUID;
CREATE INDEX "vehicles_partner_id_idx" ON "vehicles"("partner_id");
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "booking_assignments" ADD COLUMN "partner_id" UUID;
CREATE INDEX "booking_assignments_partner_id_idx" ON "booking_assignments"("partner_id");
ALTER TABLE "booking_assignments" ADD CONSTRAINT "booking_assignments_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "bookings" ADD COLUMN "completed_at" TIMESTAMPTZ;
CREATE INDEX "bookings_completed_at_idx" ON "bookings"("completed_at");

CREATE TABLE "payout_statements" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "payee_type" "PayeeType" NOT NULL,
    "driver_id" UUID,
    "partner_id" UUID,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "currency" "Currency" NOT NULL,
    "commission_bps" INTEGER NOT NULL,
    "ride_count" INTEGER NOT NULL,
    "gross_minor" INTEGER NOT NULL,
    "commission_minor" INTEGER NOT NULL,
    "payout_minor" INTEGER NOT NULL,
    "status" "StatementStatus" NOT NULL DEFAULT 'DRAFT',
    "paid_at" TIMESTAMPTZ,
    "payment_reference" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "payout_statements_pkey" PRIMARY KEY ("id"),
    -- Exactly one payee, matching the payee type
    CONSTRAINT "payout_statements_payee_check" CHECK (
      ("payee_type" = 'DRIVER' AND "driver_id" IS NOT NULL AND "partner_id" IS NULL) OR
      ("payee_type" = 'PARTNER' AND "partner_id" IS NOT NULL AND "driver_id" IS NULL))
);
CREATE UNIQUE INDEX "payout_statements_reference_key" ON "payout_statements"("reference");
CREATE INDEX "payout_statements_driver_id_idx" ON "payout_statements"("driver_id");
CREATE INDEX "payout_statements_partner_id_idx" ON "payout_statements"("partner_id");
CREATE INDEX "payout_statements_status_created_at_idx" ON "payout_statements"("status", "created_at");
ALTER TABLE "payout_statements" ADD CONSTRAINT "payout_statements_driver_id_fkey"
    FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payout_statements" ADD CONSTRAINT "payout_statements_partner_id_fkey"
    FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "payout_lines" (
    "id" UUID NOT NULL,
    "statement_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "ride_amount_minor" INTEGER NOT NULL,
    "commission_minor" INTEGER NOT NULL,
    "payout_minor" INTEGER NOT NULL,
    "completed_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "payout_lines_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payout_lines_booking_id_key" ON "payout_lines"("booking_id");
CREATE INDEX "payout_lines_statement_id_idx" ON "payout_lines"("statement_id");
ALTER TABLE "payout_lines" ADD CONSTRAINT "payout_lines_statement_id_fkey"
    FOREIGN KEY ("statement_id") REFERENCES "payout_statements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payout_lines" ADD CONSTRAINT "payout_lines_booking_id_fkey"
    FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
