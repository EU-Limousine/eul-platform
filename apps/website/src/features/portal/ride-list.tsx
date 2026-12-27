'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { PortalRideDto } from '@eul/api-client';
import { formatPickup, formatPrice } from '@/features/booking/format';

/** Booking statuses in words a guest understands (no internal dispatch steps). */
const STATUS_WORD: Record<PortalRideDto['status'], string> = {
  NEW: 'booked',
  PENDING_DISPATCH: 'booked',
  DRIVERS_NOTIFIED: 'booked',
  NEEDS_ATTENTION: 'booked',
  ASSIGNED: 'assigned',
  DRIVER_EN_ROUTE: 'onTheWay',
  ARRIVED: 'arrived',
  IN_JOURNEY: 'onBoard',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

/** Rides as cards: when, route, class, guest, price, status (and who booked, for company admins). */
export function RideList({ rides, showBooker }: { rides: PortalRideDto[]; showBooker: boolean }) {
  const t = useTranslations('portal.rides');
  const locale = useLocale();
  return (
    <ul className="divide-y divide-border rounded-card border border-border bg-surface">
      {rides.map((r) => (
        <li key={r.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[11rem_1fr_auto] sm:items-start sm:gap-6">
          <div>
            <p className="font-medium text-text tabular-nums">{formatPickup(r.pickupAt, locale)}</p>
            <p className="text-xs text-text-muted">{r.reference}{r.orderReference ? ` · ${r.orderReference}` : ''}</p>
          </div>
          <div className="min-w-0 text-sm">
            <p className="text-text"><span className="text-text-muted">{t('from')}</span> {r.pickupAddress}</p>
            <p className="text-text"><span className="text-text-muted">{t('to')}</span> {r.dropoffAddress}</p>
            <p className="mt-1 text-text-muted">
              {r.categoryName} · {t('passengers', { count: r.passengers })}
              {r.passengerName ? ` · ${r.passengerName}` : ''}
              {r.flightNumber ? ` · ${r.flightNumber}` : ''}
            </p>
            {r.chauffeurName && <p className="mt-1 text-text">{t('chauffeur', { name: r.chauffeurName })}</p>}
            {showBooker && <p className="mt-1 text-xs text-text-muted">{t('bookedBy', { name: r.bookedByName })}{r.costCentre ? ` · ${r.costCentre}` : ''}</p>}
          </div>
          <div className="text-sm sm:text-right">
            <p className="font-medium text-text tabular-nums">{formatPrice(r.priceMinor, r.currency, locale)}</p>
            <p className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-xs ${r.status === 'CANCELLED' ? 'border-border text-text-muted' : 'border-site-gold text-text'}`}>
              {t(`status.${STATUS_WORD[r.status]}`)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
