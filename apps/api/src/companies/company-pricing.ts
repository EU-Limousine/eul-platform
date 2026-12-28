import { randomInt } from 'node:crypto';

/**
 * Business-client prices (docs/business-accounts.md). Pure functions, no database.
 * Money stays in integer minor units; the discount is rounded once, in the customer's favour.
 */

export const MAX_DISCOUNT_BPS = 10_000;

/** Website price minus the company's discount. 1000 bps = 10 %. */
export function applyDiscount(listPriceMinor: number, discountBps: number): { priceMinor: number; discountMinor: number } {
  if (!Number.isInteger(listPriceMinor) || listPriceMinor < 0) throw new RangeError('listPriceMinor must be a whole number ≥ 0');
  if (!Number.isInteger(discountBps) || discountBps < 0 || discountBps > MAX_DISCOUNT_BPS) {
    throw new RangeError('discountBps must be a whole number from 0 to 10000');
  }
  // Integer maths: round the discount up (half up), so the customer never pays more than the agreed %.
  const discountMinor = Math.floor((listPriceMinor * discountBps + MAX_DISCOUNT_BPS / 2) / MAX_DISCOUNT_BPS);
  return { priceMinor: listPriceMinor - discountMinor, discountMinor };
}

// No 0/O/1/I, so a reference read out on the phone is not misheard.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Shared by the vehicles of one order, e.g. ORD-7KQ2MX. */
export function newOrderReference(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `ORD-${code}`;
}
