'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { PortalClassPriceDto } from '@eul/api-client';
import { copenhagenToday, copenhagenToUtcIso, formatPrice } from '@/features/booking/format';
import type { Place } from '@/features/booking/draft';
import { PlaceInput } from '@/features/booking/place-input';
import { Field, fieldClass } from '@/features/booking/ui';
import { cleanFlight, cleanLine, cleanPhone, cleanText, MAX } from '@/lib/input-rules';
import { openPicker } from '@/lib/open-picker';
import { getPrices, requestQuote } from './portal-api';

export interface RideDraft {
  key: string;
  pickup?: Place;
  dropoff?: Place;
  date: string;
  time: string;
  passengers: string;
  categoryId: string;
  /** Price of the chosen class for this trip, as the API last said (for the total only; the API prices again on booking). */
  priceMinor: number | null;
  passengerName: string;
  passengerPhone: string;
  flightNumber: string;
  notes: string;
}

export const newRide = (from?: RideDraft): RideDraft => ({
  key: crypto.randomUUID(),
  pickup: from?.pickup,
  dropoff: from?.dropoff,
  date: from?.date ?? '',
  time: from?.time ?? '',
  passengers: from?.passengers ?? '1',
  categoryId: '',
  priceMinor: null,
  passengerName: '',
  passengerPhone: '',
  flightNumber: '',
  notes: '',
});

const FLIGHT = /^[A-Z0-9]{2,3}[0-9]{1,4}[A-Z]?$/;

/** Problems in one ride (keys under portal.book.errors), checked before sending. */
export function rideProblems(r: RideDraft, now = new Date()): Partial<Record<'pickup' | 'dropoff' | 'when' | 'passengers' | 'class' | 'flight', string>> {
  const p: ReturnType<typeof rideProblems> = {};
  if (!r.pickup) p.pickup = 'pickup';
  if (!r.dropoff) p.dropoff = 'dropoff';
  if (!r.date || !r.time) p.when = 'when';
  else if (new Date(copenhagenToUtcIso(r.date, r.time)) <= now) p.when = 'past';
  const n = Number(r.passengers);
  if (!Number.isInteger(n) || n < 1 || n > 60) p.passengers = 'passengers';
  if (!r.categoryId) p.class = 'class';
  const flight = r.flightNumber.replace(/\s/g, '');
  if (flight && !FLIGHT.test(flight)) p.flight = 'flight';
  return p;
}

/** One vehicle of the order: trip, class with the company's price, and guest details. */
export function RideEditor({
  ride,
  index,
  total,
  showErrors,
  onChange,
  onRemove,
}: {
  ride: RideDraft;
  index: number;
  total: number;
  showErrors: boolean;
  onChange: (patch: Partial<RideDraft>) => void;
  onRemove?: () => void;
}) {
  const t = useTranslations('portal.book');
  const locale = useLocale();
  const [prices, setPrices] = useState<PortalClassPriceDto[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [priceError, setPriceError] = useState(false);
  /** Quote requests sent from this vehicle: class id → 'sending' | 'sent' | 'failed'. */
  const [quotes, setQuotes] = useState<Record<string, 'sending' | 'sent' | 'failed'>>({});
  const id = (name: string) => `ride-${index}-${name}`;
  const problems = showErrors ? rideProblems(ride) : {};
  const err = (k: keyof typeof problems) => (problems[k] ? t(`errors.${problems[k]}`) : undefined);

  const passengers = Number(ride.passengers);
  const tripReady =
    ride.pickup && ride.dropoff && ride.date && ride.time && Number.isInteger(passengers) && passengers >= 1 && passengers <= 60;
  const pickupAt = tripReady ? copenhagenToUtcIso(ride.date, ride.time) : null;

  // Ask for the company's prices 400 ms after the trip stops changing.
  useEffect(() => {
    if (!tripReady || !ride.pickup || !ride.dropoff || !pickupAt) {
      setPrices(null);
      return;
    }
    let alive = true;
    const trip = { pickup: ride.pickup, dropoff: ride.dropoff, pickupAt, passengers };
    const timer = setTimeout(() => {
      setLoading(true);
      setPriceError(false);
      getPrices(trip)
        .then((list) => {
          if (alive) setPrices(list);
        })
        .catch(() => {
          if (alive) {
            setPrices(null);
            setPriceError(true);
          }
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [tripReady, ride.pickup, ride.dropoff, pickupAt, passengers]);

  // Keep the chosen class valid for the current trip, and its price current.
  useEffect(() => {
    if (!ride.categoryId) return;
    if (!prices) {
      if (ride.priceMinor !== null) onChange({ priceMinor: null });
      return;
    }
    const chosen = prices.find((c) => c.categoryId === ride.categoryId);
    const price = chosen?.priceMinor ?? null;
    if (!chosen || !chosen.fits || price === null) onChange({ categoryId: '', priceMinor: null });
    else if (price !== ride.priceMinor) onChange({ priceMinor: price });
  }, [prices, ride.categoryId, ride.priceMinor, onChange]);

  async function sendQuote(c: PortalClassPriceDto) {
    if (!ride.pickup || !ride.dropoff || !pickupAt) return;
    setQuotes((q) => ({ ...q, [c.categoryId]: 'sending' }));
    try {
      await requestQuote({
        categoryId: c.categoryId,
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        pickupAt,
        passengers,
        passengerName: ride.passengerName.trim() || undefined,
        notes: ride.notes.trim() || undefined,
      });
      setQuotes((q) => ({ ...q, [c.categoryId]: 'sent' }));
    } catch {
      setQuotes((q) => ({ ...q, [c.categoryId]: 'failed' }));
    }
  }

  return (
    <fieldset className="relative space-y-5 rounded-card border border-border bg-surface p-5 sm:p-6">
      {/* The legend stays the fieldset's first child: it names the group for screen readers. */}
      <legend className="float-left w-full pr-24 font-display text-xl text-text">{total > 1 ? t('vehicleN', { n: index + 1 }) : t('vehicle')}</legend>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="absolute right-5 top-5 text-sm text-text-muted underline-offset-4 hover:text-text hover:underline sm:right-6 sm:top-6"
        >
          {t('remove')}
        </button>
      )}

      <div className="clear-both grid gap-4 sm:grid-cols-2">
        <PlaceInput id={id('pickup')} label={t('pickup')} value={ride.pickup} onChange={(pickup) => onChange({ pickup })} error={err('pickup')} />
        <PlaceInput id={id('dropoff')} label={t('dropoff')} value={ride.dropoff} onChange={(dropoff) => onChange({ dropoff })} error={err('dropoff')} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={id('date')} label={t('date')} error={err('when')}>
          <input
            id={id('date')}
            type="date"
            min={copenhagenToday()}
            value={ride.date}
            onClick={openPicker}
            onChange={(e) => onChange({ date: e.target.value })}
            aria-invalid={!!problems.when}
            className={fieldClass}
          />
        </Field>
        <Field id={id('time')} label={t('time')}>
          <input id={id('time')} type="time" value={ride.time} onClick={openPicker} onChange={(e) => onChange({ time: e.target.value })} aria-invalid={!!problems.when} className={fieldClass} />
        </Field>
        <Field id={id('passengers')} label={t('passengers')} error={err('passengers')}>
          <input
            id={id('passengers')}
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            value={ride.passengers}
            onChange={(e) => onChange({ passengers: e.target.value.replace(/\D/g, '').slice(0, 2) })}
            aria-invalid={!!problems.passengers}
            className={`${fieldClass} tabular-nums`}
          />
        </Field>
      </div>

      <div className="space-y-2" role="radiogroup" aria-labelledby={id('class-label')}>
        <p id={id('class-label')} className="text-sm font-medium text-text">{t('class')}</p>
        {!tripReady ? (
          <p className="text-sm text-text-muted">{t('classHint')}</p>
        ) : loading && !prices ? (
          <p role="status" className="text-sm text-text-muted">{t('pricing')}</p>
        ) : priceError ? (
          <p role="alert" className="text-sm text-danger">{t('errors.prices')}</p>
        ) : prices && prices.length === 0 ? (
          <p className="text-sm text-text-muted">{t('noClasses')}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {prices?.map((c) => {
              // The generated client types these as number | null | undefined.
              const price = c.priceMinor ?? null;
              const listPrice = c.listPriceMinor ?? null;
              const bookable = c.fits && !c.quoteOnly && price !== null;
              const checked = ride.categoryId === c.categoryId;
              return (
                <li key={c.categoryId}>
                  <label
                    className={`flex h-full cursor-pointer items-start justify-between gap-3 rounded-control border px-4 py-3 ${
                      checked ? 'border-site-dark ring-1 ring-site-dark' : 'border-border'
                    } ${bookable ? '' : c.quoteOnly && c.fits ? 'cursor-default' : 'cursor-not-allowed opacity-60'}`}
                  >
                    <span className="flex items-start gap-3">
                      <input
                        type="radio"
                        name={id('class')}
                        value={c.categoryId}
                        checked={checked}
                        disabled={!bookable}
                        onChange={() => onChange({ categoryId: c.categoryId, priceMinor: price })}
                        className="mt-1"
                      />
                      <span>
                        <span className="block font-medium text-text">{c.name}</span>
                        <span className="block text-xs text-text-muted">
                          {c.quoteOnly ? (quotes[c.categoryId] === 'sent' ? t('quoteSentHint') : t('quoteOnly')) : !c.fits ? t('tooSmall', { max: c.maxPassengers }) : t('upTo', { max: c.maxPassengers })}
                        </span>
                      </span>
                    </span>
                    {c.quoteOnly && c.fits && (
                      <span className="text-right">
                        {quotes[c.categoryId] === 'sent' ? (
                          <span role="status" className="block text-xs font-medium text-text">{t('quoteSent')}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={quotes[c.categoryId] === 'sending'}
                            onClick={(e) => {
                              e.preventDefault(); // inside the label: don't select the (disabled) radio
                              void sendQuote(c);
                            }}
                            className="rounded-control border border-border px-3 py-1.5 text-xs font-medium text-text hover:border-site-dark disabled:opacity-50"
                          >
                            {quotes[c.categoryId] === 'sending' ? t('quoteSending') : t('requestQuote')}
                          </button>
                        )}
                        {quotes[c.categoryId] === 'failed' && <span role="alert" className="mt-1 block text-xs text-danger">{t('errors.quote')}</span>}
                      </span>
                    )}
                    {bookable && price !== null && (
                      <span className="text-right tabular-nums">
                        <span className="block font-medium text-text">{formatPrice(price, c.currency, locale)}</span>
                        {listPrice !== null && listPrice > price && (
                          <span className="block text-xs text-text-muted line-through">{formatPrice(listPrice, c.currency, locale)}</span>
                        )}
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {err('class') && <p role="alert" className="text-sm text-danger">{err('class')}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id('guest')} label={t('guestName')} hint={t('guestHint')}>
          <input id={id('guest')} value={ride.passengerName} maxLength={MAX.name} autoComplete="off" onChange={(e) => onChange({ passengerName: cleanLine(e.target.value, MAX.name) })} className={fieldClass} />
        </Field>
        <Field id={id('guest-phone')} label={t('guestPhone')}>
          <input id={id('guest-phone')} type="tel" value={ride.passengerPhone} maxLength={MAX.phone} autoComplete="off" onChange={(e) => onChange({ passengerPhone: cleanPhone(e.target.value) })} className={fieldClass} />
        </Field>
        <Field id={id('flight')} label={t('flight')} error={err('flight')}>
          <input id={id('flight')} value={ride.flightNumber} maxLength={MAX.flight} placeholder="SK1234" autoComplete="off" onChange={(e) => onChange({ flightNumber: cleanFlight(e.target.value) })} aria-invalid={!!problems.flight} className={fieldClass} />
        </Field>
        <Field id={id('notes')} label={t('notes')}>
          <input id={id('notes')} value={ride.notes} maxLength={MAX.notes} autoComplete="off" onChange={(e) => onChange({ notes: cleanText(e.target.value, MAX.notes) })} className={fieldClass} />
        </Field>
      </div>
    </fieldset>
  );
}
