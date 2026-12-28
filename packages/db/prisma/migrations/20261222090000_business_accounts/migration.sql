-- Business clients (docs/business-accounts.md, slice 2): companies, bookings on account, requests linked.

CREATE TYPE "BillingMode" AS ENUM ('INVOICE', 'CARD');

CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "vat_number" TEXT,
    "billing_email" TEXT NOT NULL,
    "billing_address" TEXT,
    "contact_name" TEXT,
    "contact_phone" TEXT,
    "billing_mode" "BillingMode" NOT NULL DEFAULT 'INVOICE',
    "payment_terms_days" INTEGER NOT NULL DEFAULT 14,
    "discount_bps" INTEGER NOT NULL DEFAULT 0,
    "currency" "Currency" NOT NULL DEFAULT 'DKK',
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "companies_discount_bps_check" CHECK ("discount_bps" BETWEEN 0 AND 10000),
    CONSTRAINT "companies_payment_terms_days_check" CHECK ("payment_terms_days" BETWEEN 0 AND 120)
);

CREATE INDEX "companies_name_idx" ON "companies"("name");

-- Customers who book for a company
ALTER TABLE "customers" ADD COLUMN "company_id" UUID;
CREATE INDEX "customers_company_id_idx" ON "customers"("company_id");
ALTER TABLE "customers" ADD CONSTRAINT "customers_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Bookings on a company's account
ALTER TABLE "bookings" ADD COLUMN "company_id" UUID,
ADD COLUMN "order_reference" TEXT,
ADD COLUMN "on_account" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "cost_centre" TEXT,
ADD COLUMN "booked_by_id" UUID;
CREATE INDEX "bookings_company_id_pickup_at_idx" ON "bookings"("company_id", "pickup_at");
CREATE INDEX "bookings_order_reference_idx" ON "bookings"("order_reference");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Requests from a company
ALTER TABLE "enquiries" ADD COLUMN "company_id" UUID;
CREATE INDEX "enquiries_company_id_created_at_idx" ON "enquiries"("company_id", "created_at");
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
