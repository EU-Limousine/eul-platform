-- Vehicle class names in line with the names customers know (Blacklane, SIXT ride); see docs/vehicle-classes.md.
-- Codes are unchanged (photos and prices are keyed on them). Only classes that management has not
-- confirmed yet (is_confirmed = false, decision D-09) are renamed, so a confirmed edit made in the
-- dashboard is never overwritten.
UPDATE "vehicle_categories" SET "name" = 'Business Class', "example_model" = 'Mercedes E-Class', "sort_order" = 0 WHERE "code" = 'BUSINESS' AND "is_confirmed" = false;
UPDATE "vehicle_categories" SET "name" = 'First Class', "example_model" = 'Mercedes S-Class', "sort_order" = 1 WHERE "code" = 'FIRST' AND "is_confirmed" = false;
UPDATE "vehicle_categories" SET "name" = 'Electric Class', "example_model" = 'Mercedes EQE', "sort_order" = 2 WHERE "code" = 'ELECTRIC' AND "is_confirmed" = false;
UPDATE "vehicle_categories" SET "name" = 'Business Van', "example_model" = 'Mercedes V-Class', "sort_order" = 3 WHERE "code" = 'PREMIUM_MINIVAN' AND "is_confirmed" = false;
UPDATE "vehicle_categories" SET "name" = 'Electric Van', "example_model" = 'Mercedes EQV', "sort_order" = 4 WHERE "code" = 'PREMIUM_ELECTRIC_VAN' AND "is_confirmed" = false;
UPDATE "vehicle_categories" SET "name" = 'Minibus', "example_model" = 'Mercedes Sprinter', "sort_order" = 5 WHERE "code" = 'GROUP_SPRINTER' AND "is_confirmed" = false;
UPDATE "vehicle_categories" SET "name" = 'Luxury Bus', "example_model" = 'Mercedes coach', "sort_order" = 6 WHERE "code" = 'LUXURY_BUS' AND "is_confirmed" = false;
