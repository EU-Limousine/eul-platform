-- Fleet classes, management decision of 21 December 2026 (docs/vehicle-classes.md):
--   * Business Class and First Class become one class: "Business / First Class" (code BUSINESS).
--   * Group shuttle is now "Group Coach" (code GROUP_SPRINTER), quote only.
--   * Luxury coach is now "Luxury Bus" (code LUXURY_BUS), quote only.
-- Safe on every database state: old codes only, new codes only, or both (a seed run with the new
-- codes before this migration created duplicates; those are folded into the original row).

ALTER TABLE "vehicle_categories" ADD COLUMN "quote_only" BOOLEAN NOT NULL DEFAULT false;

-- Old code -> new code. If both rows exist, move everything to the old row, drop the duplicate,
-- then give the old row the new code. Bookings, quotes and vehicles keep pointing at the same id.
DO $$
DECLARE
  pair TEXT[];
  old_id UUID;
  new_id UUID;
BEGIN
  FOREACH pair SLICE 1 IN ARRAY ARRAY[['GROUP_SHUTTLE', 'GROUP_SPRINTER'], ['LUXURY_COACH', 'LUXURY_BUS']] LOOP
    SELECT id INTO old_id FROM "vehicle_categories" WHERE "code" = pair[1];
    SELECT id INTO new_id FROM "vehicle_categories" WHERE "code" = pair[2];
    IF old_id IS NOT NULL AND new_id IS NOT NULL THEN
      UPDATE "vehicles" SET "category_id" = old_id WHERE "category_id" = new_id;
      UPDATE "quotes" SET "category_id" = old_id WHERE "category_id" = new_id;
      UPDATE "bookings" SET "category_id" = old_id WHERE "category_id" = new_id;
      DELETE FROM "pricing_rules" WHERE "category_id" = new_id;
      DELETE FROM "vehicle_categories" WHERE "id" = new_id;
    END IF;
    IF old_id IS NOT NULL THEN
      UPDATE "vehicle_categories" SET "code" = pair[2] WHERE "id" = old_id;
    END IF;
  END LOOP;
END $$;

-- First Class joins Business: its cars move to BUSINESS; the FIRST row stays (old bookings and
-- quotes point to it) but is switched off, with its prices.
UPDATE "vehicles" SET "category_id" = (SELECT id FROM "vehicle_categories" WHERE "code" = 'BUSINESS')
  WHERE "category_id" = (SELECT id FROM "vehicle_categories" WHERE "code" = 'FIRST')
    AND EXISTS (SELECT 1 FROM "vehicle_categories" WHERE "code" = 'BUSINESS');
UPDATE "vehicle_categories" SET "is_active" = false, "sort_order" = 99 WHERE "code" = 'FIRST';
UPDATE "pricing_rules" SET "is_active" = false
  WHERE "category_id" = (SELECT id FROM "vehicle_categories" WHERE "code" = 'FIRST');

-- Names, quote-only and order (management decision, so applied whether or not a class is confirmed).
UPDATE "vehicle_categories" SET "name" = 'Business / First Class', "example_model" = 'Mercedes E- or S-Class', "sort_order" = 0 WHERE "code" = 'BUSINESS';
UPDATE "vehicle_categories" SET "sort_order" = 1 WHERE "code" = 'ELECTRIC';
UPDATE "vehicle_categories" SET "sort_order" = 2 WHERE "code" = 'PREMIUM_MINIVAN';
UPDATE "vehicle_categories" SET "sort_order" = 3 WHERE "code" = 'PREMIUM_ELECTRIC_VAN';
UPDATE "vehicle_categories" SET "name" = 'Group Coach', "quote_only" = true, "sort_order" = 4 WHERE "code" = 'GROUP_SPRINTER';
UPDATE "vehicle_categories" SET "name" = 'Luxury Bus', "quote_only" = true, "sort_order" = 5 WHERE "code" = 'LUXURY_BUS';
