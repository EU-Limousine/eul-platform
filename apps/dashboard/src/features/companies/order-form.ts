import { fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';
import type { CreateCompanyOrderDto } from '@eul/api-client';
import { TIME_ZONE } from '@eul/i18n';
import { parseMoney } from '@/shared/lib/money';

/**
 * The "book on account" form: who booked, and one block per vehicle.
 * Field names match the API's (rides.0.pickupAt, rides.0.manualPriceMinor…), so its 422 errors land on the right field.
 */

const PHONE_OR_EMPTY = /^(\+?[0-9 ()-]{6,20})?$/;
const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'rm'] as const;
export const MAX_RIDES = 10;

const place = z
  .object({ address: z.string(), lat: z.number(), lng: z.number() })
  .nullable()
  // ": boolean" on purpose: as a type guard, zod would make the output type non-null, and the form's
  // input and output types would differ (react-hook-form then needs three type arguments).
  .refine((v): boolean => v !== null, 'Choose an address from the list');

const ride = z.object({
  categoryId: z.string().min(1, 'Choose a vehicle class'),
  pickup: place,
  dropoff: place,
  /** Date, YYYY-MM-DD, Copenhagen */
  pickupAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'),
  /** Time, HH:mm, Copenhagen */
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a time'),
  passengers: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, 'A number from 1 to 60')
    .refine((v) => Number(v) >= 1 && Number(v) <= 60, 'A number from 1 to 60'),
  passengerName: z.string().trim().max(120),
  passengerPhone: z.string().trim().regex(PHONE_OR_EMPTY, 'Use digits, spaces and an optional +'),
  flightNumber: z.string().trim().max(10),
  notes: z.string().trim().max(1000),
  /** Agreed price as typed ("1200" or "1200.50"); empty = website price minus the company discount */
  manualPriceMinor: z.string().refine((v) => v.trim() === '' || parseMoney(v) !== null, 'An amount like 1200 or 1200.50'),
});

export const orderSchema = z.object({
  bookerName: z.string().trim().min(2, 'At least 2 characters').max(120),
  bookerEmail: z.email('Enter a valid email'),
  bookerPhone: z.string().trim().regex(PHONE_OR_EMPTY, 'Use digits, spaces and an optional +'),
  costCentre: z.string().trim().max(60),
  language: z.enum(LANGUAGES),
  sendEmail: z.boolean(),
  rides: z.array(ride).min(1).max(MAX_RIDES),
});

export type OrderValues = z.infer<typeof orderSchema>;
export type RideValues = OrderValues['rides'][number];

export function emptyRide(date: string): RideValues {
  return {
    categoryId: '',
    pickup: null,
    dropoff: null,
    pickupAt: date,
    time: '',
    passengers: '1',
    passengerName: '',
    passengerPhone: '',
    flightNumber: '',
    notes: '',
    manualPriceMinor: '',
  };
}

/** Copenhagen date + time → UTC ISO instant (handles summer and winter time). */
export function copenhagenToIso(date: string, time: string): string {
  return fromZonedTime(`${date}T${time}:00`, TIME_ZONE).toISOString();
}

const optional = (v: string) => v.trim() || undefined;

/** Form values → API request. Call only after validation (places are set then). */
export function toOrderRequest(v: OrderValues): CreateCompanyOrderDto {
  return {
    bookerName: v.bookerName.trim(),
    bookerEmail: v.bookerEmail.trim(),
    bookerPhone: optional(v.bookerPhone),
    costCentre: optional(v.costCentre),
    language: v.language,
    sendEmail: v.sendEmail,
    rides: v.rides.map((r) => {
      const price = r.manualPriceMinor.trim() ? parseMoney(r.manualPriceMinor) : null;
      return {
        categoryId: r.categoryId,
        pickup: r.pickup!,
        dropoff: r.dropoff!,
        pickupAt: copenhagenToIso(r.pickupAt, r.time),
        passengers: Number(r.passengers),
        passengerName: optional(r.passengerName),
        passengerPhone: optional(r.passengerPhone),
        flightNumber: optional(r.flightNumber),
        notes: optional(r.notes),
        manualPriceMinor: price ?? undefined,
      };
    }),
  };
}
