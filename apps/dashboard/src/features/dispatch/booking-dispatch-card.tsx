import { useState } from 'react';
import { Radio } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BookingDetailDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { formatDateTime, formatTime } from '@/shared/lib/format';
import { Card } from '@/shared/ui/card';
import { FormAlert, SecondaryButton } from '@/shared/ui/form';
import { ErrorState, SkeletonRows, errorMessage } from '@/shared/ui/states';
import { useBookingDispatch, useStartDispatch } from './api';
import { OfferStatus } from './offer-status';

const STARTABLE = ['NEW', 'DRIVERS_NOTIFIED', 'NEEDS_ATTENTION'];

/** On a booking: which drivers were offered the ride and how they answered, and "start / ask the next drivers". */
export function BookingDispatchCard({ booking }: { booking: BookingDetailDto }) {
  const { t } = useTranslation();
  const canAssign = useCan('dispatch.assign');
  const dispatch = useBookingDispatch(booking.id);
  const start = useStartDispatch(booking.id);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const onStart = () => {
    setMessage(null);
    start.mutate(
      { id: booking.id },
      {
        onSuccess: (r) => setMessage({ ok: true, text: t('dispatch.started', { count: r.drivers }) }),
        onError: (e) => setMessage({ ok: false, text: errorMessage(e, t('common.saveError')) }),
      },
    );
  };

  const d = dispatch.data;
  const canStart = canAssign && STARTABLE.includes(booking.status);
  return (
    <Card
      title={t('dispatch.offersTitle')}
      actions={
        canStart && d ? (
          <SecondaryButton onClick={onStart} disabled={start.isPending}>
            <Radio size={16} aria-hidden />
            {start.isPending ? t('dispatch.starting') : booking.status === 'NEW' ? t('dispatch.startNow') : t('dispatch.askNext')}
          </SecondaryButton>
        ) : undefined
      }
    >
      {dispatch.isPending ? (
        <SkeletonRows rows={3} />
      ) : dispatch.isError ? (
        <ErrorState error={dispatch.error} onRetry={() => void dispatch.refetch()} />
      ) : d ? (
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            {booking.status === 'NEW'
              ? d.autoDispatch
                ? t('dispatch.opensAt', { time: formatDateTime(d.opensAt) })
                : t('dispatch.autoOffForRide')
              : null}{' '}
            {STARTABLE.includes(booking.status) && t('dispatch.eligible', { count: d.eligibleDrivers, next: d.nextRoundDrivers })}
          </p>
          {message && (message.ok ? <p role="status" className="text-sm">{message.text}</p> : <FormAlert message={message.text} />)}
          {d.offers.length === 0 ? (
            <p className="text-sm text-text-muted">{t('dispatch.noOffers')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('dispatch.offersTitle')}</caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-muted">
                    <th scope="col" className="py-2 pr-3 font-medium">{t('dispatch.col.driver')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{t('dispatch.col.round')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{t('dispatch.col.sent')}</th>
                    <th scope="col" className="py-2 pr-3 font-medium">{t('dispatch.col.status')}</th>
                    <th scope="col" className="py-2 font-medium">{t('dispatch.col.answer')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.offers.map((o) => (
                    <tr key={o.id} className="border-b border-border last:border-0">
                      <td className="py-2 pr-3 font-medium">{o.driverName}</td>
                      <td className="py-2 pr-3 text-text-muted">{o.round === 'SPARE' ? t('dispatch.round.spare', { chunk: o.chunk ?? 1 }) : t('dispatch.round.regular')}</td>
                      <td className="py-2 pr-3 tabular-nums text-text-muted">{formatTime(o.sentAt)}</td>
                      <td className="py-2 pr-3">
                        <OfferStatus status={o.status} />
                      </td>
                      <td className="py-2 tabular-nums text-text-muted">
                        {o.respondedAt ? formatTime(o.respondedAt) : t('dispatch.until', { time: formatTime(o.expiresAt) })}
                        {o.responseReason ? ` · ${o.responseReason}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}
