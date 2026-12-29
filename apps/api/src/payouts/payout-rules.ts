import { randomInt } from 'node:crypto';
import { TIME_ZONE } from '../common/time';

/**
 * Driver and partner earnings (docs/partners-and-payouts.md). Pure functions, no database.
 * Money stays in integer minor units; the commission is rounded once (half up) and the payee gets the rest,
 * so commission + payout always equals the ride price.
 */

export const MAX_BPS = 10_000;

export function splitRide(rideAmountMinor: number, commissionBps: number): { commissionMinor: number; payoutMinor: number } {
  if (!Number.isInteger(rideAmountMinor) || rideAmountMinor < 0) throw new RangeError('rideAmountMinor must be a whole number ≥ 0');
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > MAX_BPS) {
    throw new RangeError('commissionBps must be a whole number from 0 to 10000');
  }
  const commissionMinor = Math.floor((rideAmountMinor * commissionBps + MAX_BPS / 2) / MAX_BPS);
  return { commissionMinor, payoutMinor: rideAmountMinor - commissionMinor };
}

export type Payee = { type: 'PARTNER'; id: string } | { type: 'DRIVER'; id: string };

/**
 * Who is paid for a completed ride: the partner company the driver drove for (snapshot on the assignment),
 * else the driver if they are a contractor. Employees are paid a salary: no ride earnings.
 */
export function payeeFor(ride: { partnerId: string | null; driverId: string; driverType: 'EMPLOYEE' | 'CONTRACTOR' }): Payee | null {
  if (ride.partnerId) return { type: 'PARTNER', id: ride.partnerId };
  if (ride.driverType === 'CONTRACTOR') return { type: 'DRIVER', id: ride.driverId };
  return null;
}

export const payeeKey = (p: Payee): string => `${p.type}:${p.id}`;

const offsetFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Minutes Copenhagen is ahead of UTC at this instant (60 in winter, 120 in summer). */
function offsetMinutes(instant: Date): number {
  const p = Object.fromEntries(offsetFormat.formatToParts(instant).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** 00:00 in Copenhagen on a "YYYY-MM-DD" date, as a UTC instant. */
export function copenhagenMidnight(isoDate: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new RangeError('Date must be YYYY-MM-DD');
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  // Two passes settle the offset also on the days the clocks change.
  let at = guess - offsetMinutes(new Date(guess)) * 60_000;
  at = guess - offsetMinutes(new Date(at)) * 60_000;
  return new Date(at);
}

/** Next calendar day of a "YYYY-MM-DD" date. */
export function nextDay(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Rides completed from `from` 00:00 up to and including `to` (Copenhagen days) → [gte, lt) in UTC. */
export function periodRange(from: string, to: string): { gte: Date; lt: Date } {
  if (from > to) throw new RangeError('The period must start before it ends.');
  return { gte: copenhagenMidnight(from), lt: copenhagenMidnight(nextDay(to)) };
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Payout statement reference, e.g. PAY-7KQ2MX. */
export function newStatementReference(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `PAY-${code}`;
}
