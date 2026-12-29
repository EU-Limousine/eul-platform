-- Automatic dispatch (docs/dispatch.md): off until switched on in the dashboard.
ALTER TABLE "dispatch_settings" ADD COLUMN "auto_dispatch" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "dispatch_settings" ADD COLUMN "busy_window_minutes" INTEGER NOT NULL DEFAULT 120;
ALTER TABLE "dispatch_settings" ADD CONSTRAINT "dispatch_settings_values_check" CHECK (
  "offer_timeout_seconds" BETWEEN 30 AND 86400
  AND "same_day_offer_timeout_seconds" BETWEEN 30 AND 86400
  AND "lead_time_minutes" BETWEEN 0 AND 20160
  AND "spare_chunk_size" BETWEEN 1 AND 50
  AND "busy_window_minutes" BETWEEN 0 AND 1440
  AND "same_day_escalation_minutes" BETWEEN 1 AND 1440
);
-- Finding open offers that are due to expire (sweep safety net).
CREATE INDEX "booking_driver_notifications_status_expires_at_idx" ON "booking_driver_notifications"("status", "expires_at");
