import {
  BookingStatus,
  BookingType,
  OfferRound,
  OfferStatus,
  OfferStrategy,
  type DispatchSettings,
  type Prisma,
  type PrismaClient,
} from './generated/prisma/client.js';

/**
 * Automatic dispatch (docs/dispatch.md, CLAUDE.md §4.2), shared by the worker (opens rides, expires offers,
 * starts the next round) and the API (driver declines, "dispatch again").
 *
 * Rounds:
 * 1. REGULAR: eligible on-duty drivers who are not spare that day. BROADCAST = all at once, SEQUENTIAL = one at a time.
 * 2. SPARE: that day's spare drivers, in their order, `spareChunkSize` at a time.
 * 3. Nobody left → NEEDS_ATTENTION: a dispatcher assigns by hand.
 *
 * Accepting is NOT here: it goes through the API's one locked assignment transaction.
 * Every function here locks the booking row first, so rounds, expiries and acceptance never race.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/** Statuses in which offers are out (NEEDS_ATTENTION too: a same-day ride escalated while offers still run). */
export const DISPATCHING: readonly BookingStatus[] = [BookingStatus.DRIVERS_NOTIFIED, BookingStatus.NEEDS_ATTENTION];
const OPEN_OFFER: OfferStatus[] = [OfferStatus.SENT, OfferStatus.VIEWED];
const FINISHED: BookingStatus[] = [BookingStatus.CANCELLED, BookingStatus.COMPLETED];

export type DispatchConfig = Pick<
  DispatchSettings,
  | 'autoDispatch'
  | 'regularStrategy'
  | 'offerTimeoutSeconds'
  | 'sameDayOfferTimeoutSeconds'
  | 'leadTimeMinutes'
  | 'sameDayEscalationMinutes'
  | 'spareChunkSize'
  | 'busyWindowMinutes'
>;

/** Same values as the database defaults, for a database without the settings row. */
export const DEFAULT_DISPATCH: DispatchConfig = {
  autoDispatch: false,
  regularStrategy: OfferStrategy.BROADCAST,
  offerTimeoutSeconds: 600,
  sameDayOfferTimeoutSeconds: 180,
  leadTimeMinutes: 1440,
  sameDayEscalationMinutes: 10,
  spareChunkSize: 3,
  busyWindowMinutes: 120,
};

export async function dispatchConfig(db: Db | Tx): Promise<DispatchConfig> {
  return (await db.dispatchSettings.findUnique({ where: { id: 1 } })) ?? DEFAULT_DISPATCH;
}

// ───────────────────────── Pure rules (unit-tested) ─────────────────────────

export interface DriverForDispatch {
  id: string;
  name: string;
  isActive: boolean;
  userActive: boolean;
  onDuty: boolean;
  vehicle: { isActive: boolean; categoryId: string; maxPassengers: number } | null;
  /** Position in that day's spare list; null = not spare */
  spareOrder: number | null;
  /** Pickup times of the driver's other unfinished rides */
  otherPickups: Date[];
}

export interface RideForDispatch {
  categoryId: string;
  passengers: number;
  pickupAt: Date;
}

export type Ineligible = 'inactive' | 'off-duty' | 'no-vehicle' | 'wrong-category' | 'too-small' | 'busy';

/**
 * Why a driver may not get this ride (null = may). Spare drivers don't need to be on duty:
 * being spare for the day is the agreement to be asked.
 */
export function ineligibleReason(d: DriverForDispatch, ride: RideForDispatch, busyWindowMinutes: number): Ineligible | null {
  if (!d.isActive || !d.userActive) return 'inactive';
  if (!d.onDuty && d.spareOrder === null) return 'off-duty';
  if (!d.vehicle?.isActive) return 'no-vehicle';
  if (d.vehicle.categoryId !== ride.categoryId) return 'wrong-category';
  if (d.vehicle.maxPassengers < ride.passengers) return 'too-small';
  const windowMs = busyWindowMinutes * 60_000;
  if (d.otherPickups.some((p) => Math.abs(p.getTime() - ride.pickupAt.getTime()) < windowMs)) return 'busy';
  return null;
}

export interface Batch {
  round: OfferRound;
  chunk: number | null;
  driverIds: string[];
}

/**
 * Who gets the next offers. `offered` = drivers already asked for this ride (any answer), never asked twice.
 * Regular drivers come first (fewest rides that day first, then by name); then spares in their order.
 */
export function nextBatch(input: {
  eligible: (Pick<DriverForDispatch, 'id' | 'name' | 'spareOrder'> & { ridesToday: number })[];
  offered: ReadonlySet<string>;
  spareChunksSent: number;
  strategy: OfferStrategy;
  spareChunkSize: number;
}): Batch | null {
  const fresh = input.eligible.filter((d) => !input.offered.has(d.id));
  const regular = fresh
    .filter((d) => d.spareOrder === null)
    .sort((a, b) => a.ridesToday - b.ridesToday || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  if (regular.length > 0) {
    const pick = input.strategy === OfferStrategy.SEQUENTIAL ? regular.slice(0, 1) : regular;
    return { round: OfferRound.REGULAR, chunk: null, driverIds: pick.map((d) => d.id) };
  }
  const spares = fresh.filter((d) => d.spareOrder !== null).sort((a, b) => a.spareOrder! - b.spareOrder!);
  if (spares.length > 0) {
    const size = Math.max(1, input.spareChunkSize);
    return { round: OfferRound.SPARE, chunk: input.spareChunksSent + 1, driverIds: spares.slice(0, size).map((d) => d.id) };
  }
  return null;
}

/** How long a driver has to answer. Never past the pickup time itself. */
export function offerExpiry(type: BookingType, pickupAt: Date, cfg: DispatchConfig, now: Date): Date {
  const seconds = type === BookingType.SAME_DAY ? cfg.sameDayOfferTimeoutSeconds : cfg.offerTimeoutSeconds;
  return new Date(Math.min(now.getTime() + seconds * 1000, Math.max(pickupAt.getTime(), now.getTime() + 30_000)));
}

/** When dispatch starts for a ride: `leadTimeMinutes` before pickup (or now, if that has passed). */
export function dispatchOpensAt(pickupAt: Date, cfg: Pick<DispatchConfig, 'leadTimeMinutes'>): Date {
  return new Date(pickupAt.getTime() - cfg.leadTimeMinutes * 60_000);
}

/** Copenhagen calendar date as a DATE column value (midnight UTC), for the spare list. */
export function copenhagenDay(instant: Date): Date {
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
  return new Date(`${iso}T00:00:00Z`);
}

// ───────────────────────── Database steps ─────────────────────────

/** What the caller must do after the transaction committed (send pushes, schedule expiries, alert). */
export interface DispatchOutcome {
  bookingId: string;
  offers: { offerId: string; driverUserId: string; expiresAt: Date }[];
  /** True when the ride just became NEEDS_ATTENTION */
  needsAttention: boolean;
  /** Same-day ride just opened: check again after `sameDayEscalationMinutes` */
  escalateAt: Date | null;
}

interface LockedBooking {
  id: string;
  status: BookingStatus;
  type: BookingType;
  categoryId: string;
  passengers: number;
  pickupAt: Date;
}

async function lockBooking(tx: Tx, bookingId: string): Promise<LockedBooking | null> {
  const rows = await tx.$queryRaw<{ id: string; status: BookingStatus; type: BookingType; category_id: string; passengers: number; pickup_at: Date }[]>`
    SELECT id::text AS id, status::text AS status, type::text AS type, category_id::text AS category_id, passengers, pickup_at
    FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;
  const r = rows[0];
  return r ? { id: r.id, status: r.status, type: r.type, categoryId: r.category_id, passengers: r.passengers, pickupAt: r.pickup_at } : null;
}

async function setStatus(tx: Tx, booking: LockedBooking, to: BookingStatus, reason: string): Promise<void> {
  if (booking.status === to) return;
  await tx.booking.update({ where: { id: booking.id }, data: { status: to } });
  await tx.bookingStatusHistory.create({ data: { bookingId: booking.id, fromStatus: booking.status, toStatus: to, reason } });
  await tx.auditLog.create({
    data: { actorLabel: 'system', action: 'dispatch.status', entityType: 'booking', entityId: booking.id, before: { status: booking.status }, after: { status: to, reason } },
  });
  booking.status = to;
}

/** Eligible drivers for this ride, with the facts nextBatch needs. */
async function eligibleDrivers(tx: Db | Tx, ride: LockedBooking, cfg: DispatchConfig) {
  const day = copenhagenDay(ride.pickupAt);
  const drivers = await tx.driver.findMany({
    include: {
      user: { select: { name: true, isActive: true } },
      vehicle: { include: { category: { select: { maxPassengers: true } } } },
      spareDays: { where: { date: day } },
      assignments: {
        where: {
          bookingId: { not: ride.id },
          booking: { status: { notIn: FINISHED }, pickupAt: { gte: new Date(ride.pickupAt.getTime() - 26 * 3_600_000), lte: new Date(ride.pickupAt.getTime() + 26 * 3_600_000) } },
        },
        select: { booking: { select: { pickupAt: true } } },
      },
    },
    where: { isActive: true, user: { isActive: true } },
  });
  const dayKey = day.toISOString().slice(0, 10);
  return drivers
    .map((d) => {
      const facts: DriverForDispatch = {
        id: d.id,
        name: d.user.name,
        isActive: d.isActive,
        userActive: d.user.isActive,
        onDuty: d.isAvailable,
        vehicle: d.vehicle ? { isActive: d.vehicle.isActive, categoryId: d.vehicle.categoryId, maxPassengers: d.vehicle.category.maxPassengers } : null,
        spareOrder: d.spareDays[0]?.sortOrder ?? null,
        otherPickups: d.assignments.map((a) => a.booking.pickupAt),
      };
      return { facts, userId: d.userId, ridesToday: d.assignments.filter((a) => copenhagenDay(a.booking.pickupAt).toISOString().slice(0, 10) === dayKey).length };
    })
    .filter((d) => ineligibleReason(d.facts, ride, cfg.busyWindowMinutes) === null);
}

/** Sends the next round, or marks the ride NEEDS_ATTENTION when nobody is left. Caller holds the lock. */
async function sendNextRound(tx: Tx, booking: LockedBooking, cfg: DispatchConfig, now: Date): Promise<DispatchOutcome> {
  const outcome: DispatchOutcome = { bookingId: booking.id, offers: [], needsAttention: false, escalateAt: null };
  const previous = await tx.bookingDriverNotification.findMany({ where: { bookingId: booking.id }, select: { driverId: true, round: true, chunk: true } });
  const eligible = await eligibleDrivers(tx, booking, cfg);
  const batch = nextBatch({
    eligible: eligible.map((d) => ({ id: d.facts.id, name: d.facts.name, spareOrder: d.facts.spareOrder, ridesToday: d.ridesToday })),
    offered: new Set(previous.map((p) => p.driverId)),
    spareChunksSent: Math.max(0, ...previous.filter((p) => p.round === OfferRound.SPARE).map((p) => p.chunk ?? 0)),
    strategy: cfg.regularStrategy,
    spareChunkSize: cfg.spareChunkSize,
  });

  if (!batch) {
    if (booking.status !== BookingStatus.NEEDS_ATTENTION) {
      await setStatus(tx, booking, BookingStatus.NEEDS_ATTENTION, previous.length ? 'No driver accepted' : 'No eligible driver');
      outcome.needsAttention = true;
    }
    return outcome;
  }

  if (booking.status === BookingStatus.NEW) await setStatus(tx, booking, BookingStatus.PENDING_DISPATCH, 'Dispatch window opened');
  if (booking.status === BookingStatus.PENDING_DISPATCH) await setStatus(tx, booking, BookingStatus.DRIVERS_NOTIFIED, 'Offers sent');

  const expiresAt = offerExpiry(booking.type, booking.pickupAt, cfg, now);
  const userOf = new Map(eligible.map((d) => [d.facts.id, d.userId]));
  for (const driverId of batch.driverIds) {
    const offer = await tx.bookingDriverNotification.create({
      data: { bookingId: booking.id, driverId, round: batch.round, chunk: batch.chunk, sentAt: now, expiresAt },
    });
    outcome.offers.push({ offerId: offer.id, driverUserId: userOf.get(driverId)!, expiresAt });
  }
  await tx.auditLog.create({
    data: {
      actorLabel: 'system',
      action: 'dispatch.offers.sent',
      entityType: 'booking',
      entityId: booking.id,
      after: { round: batch.round, chunk: batch.chunk, driverIds: batch.driverIds, expiresAt: expiresAt.toISOString() },
    },
  });
  return outcome;
}

/**
 * Starts dispatch for a NEW ride whose window is open. No-op if switched off, not NEW, or in the past.
 * `force` (a dispatcher pressed "Start dispatch"): also when automatic dispatch is off or the window is not open yet.
 */
export async function openDispatch(db: Db, bookingId: string, now = new Date(), opts: { force?: boolean } = {}): Promise<DispatchOutcome | null> {
  const cfg = await dispatchConfig(db);
  if (!cfg.autoDispatch && !opts.force) return null;
  return db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, bookingId);
    if (!booking || booking.status !== BookingStatus.NEW) return null;
    if (booking.pickupAt <= now) return null;
    if (!opts.force && dispatchOpensAt(booking.pickupAt, cfg) > now) return null;
    const outcome = await sendNextRound(tx, booking, cfg, now);
    if (booking.type === BookingType.SAME_DAY && outcome.offers.length > 0) {
      outcome.escalateAt = new Date(now.getTime() + cfg.sameDayEscalationMinutes * 60_000);
    }
    return outcome;
  });
}

/**
 * After a decline or an expiry: if no offer is still open, send the next round (or NEEDS_ATTENTION).
 * Also used by "dispatch again" from the dashboard (`restart`: a NEEDS_ATTENTION ride with nobody left
 * gets offers again for drivers who were not asked yet, e.g. who went on duty since).
 */
export async function advanceDispatch(db: Db, bookingId: string, now = new Date()): Promise<DispatchOutcome | null> {
  const cfg = await dispatchConfig(db);
  return db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, bookingId);
    if (!booking || !DISPATCHING.includes(booking.status)) return null;
    const open = await tx.bookingDriverNotification.count({ where: { bookingId, status: { in: OPEN_OFFER }, expiresAt: { gt: now } } });
    if (open > 0) return null;
    return sendNextRound(tx, booking, cfg, now);
  });
}

/** Offer's time is up. Returns the booking to advance, or null if the offer was already answered. */
export async function expireOffer(db: Db, offerId: string, now = new Date()): Promise<string | null> {
  const offer = await db.bookingDriverNotification.findUnique({ where: { id: offerId }, select: { bookingId: true } });
  if (!offer) return null;
  return db.$transaction(async (tx) => {
    await lockBooking(tx, offer.bookingId);
    const expired = await tx.bookingDriverNotification.updateMany({
      where: { id: offerId, status: { in: OPEN_OFFER }, expiresAt: { lte: new Date(now.getTime() + 1000) } },
      data: { status: OfferStatus.EXPIRED, respondedAt: now },
    });
    if (expired.count === 0) return null;
    await tx.auditLog.create({ data: { actorLabel: 'system', action: 'dispatch.offer.expired', entityType: 'offer', entityId: offerId, after: { bookingId: offer.bookingId } } });
    return offer.bookingId;
  });
}

/** Same-day ride still without a driver after `sameDayEscalationMinutes`: alert dispatchers; offers keep running. */
export async function escalateSameDay(db: Db, bookingId: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, bookingId);
    if (!booking || booking.status !== BookingStatus.DRIVERS_NOTIFIED) return false;
    await setStatus(tx, booking, BookingStatus.NEEDS_ATTENTION, 'Same-day ride not accepted in time');
    return true;
  });
}

/** For the worker's minute sweep: NEW rides whose window is open, and open offers past their time. */
export async function dueDispatchWork(db: Db, now = new Date()): Promise<{ bookingIds: string[]; offerIds: string[] }> {
  const cfg = await dispatchConfig(db);
  const bookings = cfg.autoDispatch
    ? await db.booking.findMany({
        where: { status: BookingStatus.NEW, pickupAt: { gt: now, lte: new Date(now.getTime() + cfg.leadTimeMinutes * 60_000) } },
        select: { id: true },
        orderBy: { pickupAt: 'asc' },
        take: 200,
      })
    : [];
  const offers = await db.bookingDriverNotification.findMany({
    where: { status: { in: OPEN_OFFER }, expiresAt: { lt: new Date(now.getTime() - 30_000) } },
    select: { id: true },
    take: 500,
  });
  return { bookingIds: bookings.map((b) => b.id), offerIds: offers.map((o) => o.id) };
}

/**
 * For the dashboard, without changing anything: how many drivers the next round would ask,
 * and how many can take the ride at all right now. Not locked: the real round decides.
 */
export async function previewNextRound(db: Db, bookingId: string): Promise<{ nextRound: number; eligible: number } | null> {
  const cfg = await dispatchConfig(db);
  const row = await db.booking.findUnique({ where: { id: bookingId }, select: { id: true, status: true, type: true, categoryId: true, passengers: true, pickupAt: true } });
  if (!row) return null;
  const eligible = await eligibleDrivers(db, row, cfg);
  const previous = await db.bookingDriverNotification.findMany({ where: { bookingId }, select: { driverId: true, round: true, chunk: true } });
  const batch = nextBatch({
    eligible: eligible.map((d) => ({ id: d.facts.id, name: d.facts.name, spareOrder: d.facts.spareOrder, ridesToday: d.ridesToday })),
    offered: new Set(previous.map((p) => p.driverId)),
    spareChunksSent: Math.max(0, ...previous.filter((p) => p.round === OfferRound.SPARE).map((p) => p.chunk ?? 0)),
    strategy: cfg.regularStrategy,
    spareChunkSize: cfg.spareChunkSize,
  });
  return { nextRound: batch?.driverIds.length ?? 0, eligible: eligible.length };
}
