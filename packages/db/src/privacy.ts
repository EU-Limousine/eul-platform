import type { Prisma, PrismaClient } from './generated/prisma/client.js';

/**
 * GDPR helpers shared by the API (export / erase on request, Art. 15 / 17) and the worker
 * (retention job). Erasure ANONYMISES instead of deleting bookings and payments: the Danish
 * Bookkeeping Act requires accounting records (reference, date, amount) to be kept, but not who
 * travelled or where from. Everything personal is replaced; amounts, dates and statuses stay.
 */

export const ERASED = '[erased]';
type Db = PrismaClient | Prisma.TransactionClient;

/** Unique placeholder for customers.email (the column is unique). `.invalid` can never receive mail. */
export function erasedEmail(id: string): string {
  return `erased-${id}@erased.invalid`;
}

export interface ErasureCounts {
  bookings: number;
  quotes: number;
  checkouts: number;
  enquiries: number;
  notifications: number;
  auditEntries: number;
}

/** Remove personal data from these bookings and from their quotes, checkouts and notification logs. */
export async function anonymiseBookings(db: Db, bookingIds: string[], now = new Date()): Promise<Omit<ErasureCounts, 'enquiries' | 'auditEntries'>> {
  if (bookingIds.length === 0) return { bookings: 0, quotes: 0, checkouts: 0, notifications: 0 };
  const bookings = await db.booking.updateMany({
    where: { id: { in: bookingIds } },
    data: {
      pickupAddress: ERASED,
      dropoffAddress: ERASED,
      pickupLat: 0,
      pickupLng: 0,
      dropoffLat: 0,
      dropoffLng: 0,
      passengerName: null,
      passengerPhone: null,
      flightNumber: null,
      notes: null,
      contactName: null,
      contactPhone: null,
      anonymisedAt: now,
    },
  });
  const quotes = await db.quote.updateMany({
    where: { booking: { id: { in: bookingIds } } },
    data: { pickupAddress: ERASED, dropoffAddress: ERASED, pickupLat: 0, pickupLng: 0, dropoffLat: 0, dropoffLng: 0 },
  });
  const checkouts = await db.checkoutSession.updateMany({
    where: { bookingId: { in: bookingIds } },
    data: anonymousCheckout,
  });
  const notifications = await db.notificationLog.updateMany({
    where: { bookingId: { in: bookingIds } },
    data: { recipient: ERASED },
  });
  return { bookings: bookings.count, quotes: quotes.count, checkouts: checkouts.count, notifications: notifications.count };
}

const anonymousCheckout = {
  customerEmail: ERASED,
  customerName: ERASED,
  customerPhone: null,
  passengerName: null,
  passengerPhone: null,
  flightNumber: null,
  notes: null,
} satisfies Prisma.CheckoutSessionUpdateManyMutationInput;

/** Every string in a JSON value that contains one of the needles becomes ERASED. */
export function scrubJson(value: unknown, needles: string[]): unknown {
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    return needles.some((n) => lower.includes(n)) ? ERASED : value;
  }
  if (Array.isArray(value)) return value.map((v) => scrubJson(v, needles));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubJson(v, needles)]));
  }
  return value;
}

/** Remove copies of these values (email, phone…) from audit_logs before/after. Returns rows changed. */
export async function scrubAuditLog(db: Db, values: (string | null | undefined)[]): Promise<number> {
  const needles = [...new Set(values.filter((v): v is string => !!v && v.trim().length >= 4).map((v) => v.trim().toLowerCase()))];
  let changed = 0;
  for (const needle of needles) {
    const pattern = `%${needle.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const rows = await db.$queryRaw<{ id: string; before: unknown; after: unknown }[]>`
      SELECT id, before, after FROM audit_logs
      WHERE before::text ILIKE ${pattern} OR after::text ILIKE ${pattern}`;
    for (const row of rows) {
      await db.auditLog.update({
        where: { id: row.id },
        data: {
          before: (scrubJson(row.before, needles) ?? undefined) as Prisma.InputJsonValue | undefined,
          after: (scrubJson(row.after, needles) ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
      changed++;
    }
  }
  return changed;
}

/**
 * Erase everything tied to one email address (GDPR Art. 17): anonymise the customer's bookings and the
 * customer row, anonymise checkouts, delete website messages, and scrub copies from notification and
 * audit logs. Works also when the address never booked (only enquiries / abandoned checkouts).
 * Run inside a transaction. The caller checks that no booking is still open.
 */
export async function eraseEmail(db: Db, rawEmail: string, now = new Date()): Promise<{ customerId: string | null; counts: ErasureCounts }> {
  const email = rawEmail.trim();
  const customer = await db.customer.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  const bookingIds = customer
    ? (await db.booking.findMany({ where: { customerId: customer.id }, select: { id: true } })).map((b) => b.id)
    : [];
  const fromBookings = await anonymiseBookings(db, bookingIds, now);

  // Checkouts that never became a booking (abandoned, failed) and their quotes.
  const byEmail = { customerEmail: { equals: email, mode: 'insensitive' as const } };
  const openCheckouts = await db.checkoutSession.findMany({ where: { ...byEmail, bookingId: null }, select: { quoteId: true } });
  const quotes = await db.quote.updateMany({
    where: { id: { in: openCheckouts.map((c) => c.quoteId) }, booking: null },
    data: { pickupAddress: ERASED, dropoffAddress: ERASED, pickupLat: 0, pickupLng: 0, dropoffLat: 0, dropoffLng: 0 },
  });
  const checkouts = await db.checkoutSession.updateMany({ where: byEmail, data: anonymousCheckout });
  const enquiries = await db.enquiry.deleteMany({ where: { email: { equals: email, mode: 'insensitive' } } });
  const notifications = await db.notificationLog.updateMany({
    where: { recipient: { equals: email, mode: 'insensitive' } },
    data: { recipient: ERASED },
  });
  const auditEntries = await scrubAuditLog(db, [email, customer?.phone]);

  if (customer) {
    await db.customer.update({
      where: { id: customer.id },
      data: { email: erasedEmail(customer.id), name: ERASED, phone: null, anonymisedAt: now, passwordHash: null, portalDisabledAt: now },
    });
    // Company portal: no way back in after erasure.
    await db.portalToken.deleteMany({ where: { customerId: customer.id } });
    await db.portalRefreshToken.deleteMany({ where: { customerId: customer.id } });
  }

  return {
    customerId: customer?.id ?? null,
    counts: {
      bookings: fromBookings.bookings,
      quotes: fromBookings.quotes + quotes.count,
      checkouts: fromBookings.checkouts + checkouts.count,
      enquiries: enquiries.count,
      notifications: fromBookings.notifications + notifications.count,
      auditEntries,
    },
  };
}

/** Booking statuses that are finished: a customer with other bookings cannot be erased yet. */
export const FINISHED_BOOKING_STATUSES = ['COMPLETED', 'CANCELLED'] as const;
