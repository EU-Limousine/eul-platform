/**
 * Seed: first SUPER_ADMIN, vehicle categories, demo pricing, dispatch settings.
 *
 * Vehicle categories and prices come from denmark_limousine_fleet_data.xlsx and are
 * marked isConfirmed = false until management answers D-09 (fleet) and D-06 (pricing).
 * Safe to run many times (upserts).
 */
import argon2 from 'argon2';
import { createPrismaClient, Currency, StaffRole } from '../src/index.js';

const prisma = createPrismaClient();

// Source: fleet spreadsheet. Unconfirmed demo data (D-09). "Starting Price" in EUR → base fare.
// Classes and names: management decision of 21 December 2026 (docs/vehicle-classes.md).
// Codes never change: photos (fleet-<code>.jpg) and prices are keyed on them.
// quoteOnly = no online price; the website asks for a quote (startingEur still seeds a rule for staff use later).
const categories = [
  { code: 'BUSINESS', name: 'Business / First Class', exampleModel: 'Mercedes E- or S-Class', maxPassengers: 3, luggageNote: '3 bags', startingEur: 120, quoteOnly: false },
  { code: 'ELECTRIC', name: 'Electric Class', exampleModel: 'Mercedes EQE', maxPassengers: 3, luggageNote: '3 bags', startingEur: 120, quoteOnly: false },
  { code: 'PREMIUM_MINIVAN', name: 'Business Van', exampleModel: 'Mercedes V-Class', maxPassengers: 7, luggageNote: '6 luggage + 5 small luggage', startingEur: 140, quoteOnly: false },
  { code: 'PREMIUM_ELECTRIC_VAN', name: 'Electric Van', exampleModel: 'Mercedes EQV', maxPassengers: 7, luggageNote: '6 luggage + 5 small luggage', startingEur: 140, quoteOnly: false },
  { code: 'GROUP_SPRINTER', name: 'Group Coach', exampleModel: 'Mercedes Sprinter', maxPassengers: 16, luggageNote: 'Small bags capacity', startingEur: 270, quoteOnly: true },
  { code: 'LUXURY_BUS', name: 'Luxury Bus', exampleModel: 'Mercedes coach', maxPassengers: 50, luggageNote: 'Large luggage capacity', startingEur: null, quoteOnly: true },
] as const;

async function seedAdmin(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env');
  if (password.length < 12) throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters');

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: 'Super Admin', passwordHash: await argon2.hash(password) },
  });
  await prisma.userRole.upsert({
    where: { userId_role: { userId: user.id, role: StaffRole.SUPER_ADMIN } },
    update: {},
    create: { userId: user.id, role: StaffRole.SUPER_ADMIN },
  });
  console.log(`Super admin ready: ${email}`);
}

async function seedFleet(): Promise<void> {
  for (const [index, c] of categories.entries()) {
    const category = await prisma.vehicleCategory.upsert({
      where: { code: c.code },
      update: {},
      create: {
        code: c.code,
        name: c.name,
        exampleModel: c.exampleModel,
        maxPassengers: c.maxPassengers,
        luggageNote: c.luggageNote,
        sortOrder: index,
        isConfirmed: false,
        quoteOnly: c.quoteOnly,
      },
    });
    if (c.startingEur !== null) {
      await prisma.pricingRule.upsert({
        where: { categoryId_currency: { categoryId: category.id, currency: Currency.EUR } },
        update: {},
        create: {
          categoryId: category.id,
          currency: Currency.EUR,
          baseFareMinor: c.startingEur * 100,
          minimumFareMinor: c.startingEur * 100,
          perKmMinor: 0, // TODO(decision D-06): pricing model not decided
          isConfirmed: false,
        },
      });
    }
  }
  console.log(`Vehicle categories: ${categories.length} (unconfirmed, D-09)`);
}

async function seedDispatchSettings(): Promise<void> {
  await prisma.dispatchSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  console.log('Dispatch settings ready (placeholder values, D-03/D-04/D-22)');
}

async function main(): Promise<void> {
  await seedAdmin();
  await seedFleet();
  await seedDispatchSettings();
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
