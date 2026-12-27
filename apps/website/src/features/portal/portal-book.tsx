'use client';

import { useCallback, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { CompanyOrderCreatedDto, PortalOrderDto } from '@eul/api-client';
import { copenhagenToUtcIso, formatPickup, formatPrice } from '@/features/booking/format';
import { Field, fieldClass, PrimaryButton } from '@/features/booking/ui';
import { Link } from '@/i18n/navigation';
import { cleanLine } from '@/lib/input-rules';
import { PortalApiError, placeOrder } from './portal-api';
import { usePortalMe } from './portal-shell';
import { newRide, RideEditor, rideProblems, type RideDraft } from './ride-editor';

const MAX_RIDES = 10;
const COST_CENTRE_MAX = 60;

/** Book one or more vehicles on the company's account (monthly invoice). */
export function PortalBook() {
  const t = useTranslations('portal.book');
  const tp = useTranslations('portal');
  const locale = useLocale();
  const me = usePortalMe();
  const [rides, setRides] = useState<RideDraft[]>(() => [newRide()]);
  const [costCentre, setCostCentre] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<CompanyOrderCreatedDto | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  const update = useCallback((key: string, patch: Partial<RideDraft>) => {
    setRides((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }, []);
  // One stable callback per ride, so the editor's effects don't rerun on every render.
  const handlers = useRef(new Map<string, (patch: Partial<RideDraft>) => void>());
  const handlerFor = (key: string) => {
    let h = handlers.current.get(key);
    if (!h) {
      h = (patch) => update(key, patch);
      handlers.current.set(key, h);
    }
    return h;
  };

  const priced = rides.every((r) => r.priceMinor !== null);
  const total = rides.reduce((sum, r) => sum + (r.priceMinor ?? 0), 0);

  async function submit() {
    setShowErrors(true);
    setError(null);
    if (rides.some((r) => Object.keys(rideProblems(r)).length > 0)) {
      setError(t('errors.check'));
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const order: PortalOrderDto = {
      costCentre: costCentre.trim() || undefined,
      rides: rides.map((r) => ({
        categoryId: r.categoryId,
        pickup: r.pickup!,
        dropoff: r.dropoff!,
        pickupAt: copenhagenToUtcIso(r.date, r.time),
        passengers: Number(r.passengers),
        passengerName: r.passengerName.trim() || undefined,
        passengerPhone: r.passengerPhone.trim() || undefined,
        flightNumber: r.flightNumber.replace(/\s/g, '') || undefined,
        notes: r.notes.trim() || undefined,
      })),
    };
    setSending(true);
    try {
      setDone(await placeOrder(order));
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof PortalApiError && err.status === 422 ? t('errors.rejected') : err instanceof PortalApiError && err.status === 429 ? tp('errors.rateLimited') : tp('errors.generic'));
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <section className="space-y-6" aria-live="polite">
        <div>
          <h1 className="font-display text-3xl text-text">{t('doneTitle')}</h1>
          <p className="mt-2 text-text-muted">{t('doneText', { reference: done.orderReference })}</p>
        </div>
        <ul className="divide-y divide-border rounded-card border border-border bg-surface">
          {done.bookings.map((b) => (
            <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-3 px-5 py-4">
              <span>
                <span className="block font-medium text-text tabular-nums">{formatPickup(b.pickupAt, locale)}</span>
                <span className="block text-sm text-text-muted">{b.categoryName} · {b.reference}</span>
              </span>
              <span className="font-medium text-text tabular-nums">{formatPrice(b.priceMinor, b.currency, locale)}</span>
            </li>
          ))}
          <li className="flex justify-between px-5 py-4 font-medium text-text">
            <span>{t('totalOnAccount')}</span>
            <span className="tabular-nums">{formatPrice(done.totalMinor, done.currency, locale)}</span>
          </li>
        </ul>
        <p className="text-sm text-text-muted">{t('doneNext')}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/portal/rides" className="rounded-control bg-site-dark px-5 py-3 text-sm font-medium text-on-dark">{t('seeRides')}</Link>
          <button
            type="button"
            onClick={() => {
              setDone(null);
              setRides([newRide()]);
              setShowErrors(false);
            }}
            className="rounded-control border border-border px-5 py-3 text-sm text-text"
          >
            {t('bookMore')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-3xl text-text">{t('title')}</h1>
        <p className="mt-2 max-w-2xl text-text-muted">{t('intro', { company: me.company.name })}</p>
      </div>

      {rides.map((ride, i) => (
        <RideEditor
          key={ride.key}
          ride={ride}
          index={i}
          total={rides.length}
          showErrors={showErrors}
          onChange={handlerFor(ride.key)}
          onRemove={rides.length > 1 ? () => setRides((list) => list.filter((r) => r.key !== ride.key)) : undefined}
        />
      ))}

      {rides.length < MAX_RIDES && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setRides((list) => [...list, newRide(list[list.length - 1])])}
            className="rounded-control border border-border bg-surface px-4 py-2.5 text-sm text-text"
          >
            {t('addSameTrip')}
          </button>
          <button type="button" onClick={() => setRides((list) => [...list, newRide()])} className="rounded-control border border-border bg-surface px-4 py-2.5 text-sm text-text">
            {t('addOther')}
          </button>
        </div>
      )}

      <div className="space-y-5 rounded-card border border-border bg-surface p-5 sm:p-6">
        <Field id="cost-centre" label={t('costCentre')} hint={t('costCentreHint')}>
          <input id="cost-centre" value={costCentre} maxLength={COST_CENTRE_MAX} autoComplete="off" onChange={(e) => setCostCentre(cleanLine(e.target.value, COST_CENTRE_MAX))} className={fieldClass} />
        </Field>
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-5">
          <div>
            <p className="text-sm text-text-muted">{t('total', { count: rides.length })}</p>
            <p className="font-display text-2xl text-text tabular-nums">{priced ? formatPrice(total, me.company.currency, locale) : '—'}</p>
            <p className="mt-1 text-xs text-text-muted">{t('onAccountNote')}</p>
          </div>
          <PrimaryButton onClick={() => void submit()} disabled={sending}>
            {sending ? t('sending') : t('submit', { count: rides.length })}
          </PrimaryButton>
        </div>
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
