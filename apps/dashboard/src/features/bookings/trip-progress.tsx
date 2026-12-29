import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BookingDetailDto, TripStep } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { Card } from '@/shared/ui/card';
import { FormAlert } from '@/shared/ui/form';
import { errorMessage } from '@/shared/ui/states';
import { useTripStatus } from './api';

const STEPS = ['DRIVER_EN_ROUTE', 'ARRIVED', 'IN_JOURNEY', 'COMPLETED'] as const satisfies readonly TripStep[];
const ORDER = ['ASSIGNED', ...STEPS] as const;

/**
 * Until the driver app sends it (phase 1C), the dispatcher records the trip: the next step, or
 * "Completed" directly (the steps in between are filled in). Only completed rides count for payouts.
 */
export function TripProgressCard({ booking }: { booking: BookingDetailDto }) {
  const { t } = useTranslation();
  const canWrite = useCan('bookings.write');
  const trip = useTripStatus(booking.id);
  const [error, setError] = useState<string | null>(null);
  const at = ORDER.indexOf(booking.status as (typeof ORDER)[number]);
  if (!booking.assignment || at < 0) return null;

  const next = STEPS[at]; // ORDER is STEPS shifted by one
  const done = booking.status === 'COMPLETED';

  const move = (status: TripStep) => {
    setError(null);
    trip.mutate({ id: booking.id, data: { status } }, { onError: (e) => setError(errorMessage(e, t('common.saveError'))) });
  };

  return (
    <Card title={t('trip.title')}>
      <ol className="mb-4 flex flex-wrap gap-2 text-xs" aria-label={t('trip.title')}>
        {STEPS.map((step, i) => {
          const reached = i < at;
          return (
            <li
              key={step}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${reached ? 'border-success/40 text-success' : 'border-border text-text-muted'}`}
            >
              {reached && <CheckCircle2 size={14} aria-hidden />} {t(`trip.steps.${step}`)}
              <span className="sr-only">{reached ? t('trip.done') : t('trip.notYet')}</span>
            </li>
          );
        })}
      </ol>
      <FormAlert message={error} />
      {done ? (
        <p className="text-sm text-text-muted">{t('trip.completedHint')}</p>
      ) : canWrite && next ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={trip.isPending}
            onClick={() => move(next)}
            className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {t(`trip.actions.${next}`)}
          </button>
          {next !== 'COMPLETED' && (
            <button
              type="button"
              disabled={trip.isPending}
              onClick={() => move('COMPLETED')}
              className="rounded-control border border-border px-4 py-2 text-sm disabled:opacity-50"
            >
              {t('trip.actions.COMPLETED')}
            </button>
          )}
        </div>
      ) : null}
      <p className="mt-3 text-xs text-text-muted">{t('trip.hint')}</p>
    </Card>
  );
}
