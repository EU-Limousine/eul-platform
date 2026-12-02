-- GDPR: per-booking contact snapshot (audit M4) and anonymisation markers.
ALTER TABLE "customers" ADD COLUMN "anonymised_at" TIMESTAMPTZ;

ALTER TABLE "bookings" ADD COLUMN "contact_name" TEXT,
ADD COLUMN "contact_phone" TEXT,
ADD COLUMN "anonymised_at" TIMESTAMPTZ;

CREATE INDEX "bookings_anonymised_at_pickup_at_idx" ON "bookings"("anonymised_at", "pickup_at");

-- Existing bookings keep showing the customer row's name/phone (contact_* is NULL → fallback).
