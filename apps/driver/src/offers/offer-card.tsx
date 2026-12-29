import { useQueryClient } from '@tanstack/react-query';
import { Clock, MapPin, Flag, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, useDriverRidesAccept, useDriverRidesDecline, type DriverOfferDto } from '@eul/api-client';
import { errorMessage } from '@/shared/errors';
import { navigate } from '@/shared/router';
import { formatCountdown, formatPickup } from '@/shared/time';
import { Button, Card } from '@/shared/ui';
import { useCountdown } from './use-countdown';

/**
 * One ride offer: where, when, what, and the time left to answer. No optimistic updates:
 * the button shows the server's answer, and 409 means someone else was faster.
 */
export function OfferCard({ offer, offsetMs }: { offer: DriverOfferDto; offsetMs: number }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const left = useCountdown(offer.expiresAt, offsetMs);
  const accept = useDriverRidesAccept();
  const decline = useDriverRidesDecline();
  const [message, setMessage] = useState<string | null>(null);
  const open = offer.canAccept && left > 0 && !message;
  const busy = accept.isPending || decline.isPending;

  const onAccept = () =>
    accept.mutate(
      { id: offer.id },
      {
        onSuccess: (r) => {
          void queryClient.invalidateQueries();
          navigate(`/rides/${r.bookingId}`);
        },
        onError: (err) => {
          setMessage(err instanceof ApiError && err.status === 409 ? t('offers.gone') : errorMessage(err, t('offers.acceptFailed')));
          void queryClient.invalidateQueries();
        },
      },
    );
  const onDecline = () =>
    decline.mutate(
      { id: offer.id, data: {} },
      {
        onSuccess: () => void queryClient.invalidateQueries(),
        onError: (err) => setMessage(errorMessage(err, t('offers.declineFailed'))),
      },
    );

  return (
    <Card className={open ? 'border-gold' : 'opacity-70'}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg font-semibold">{formatPickup(offer.ride.pickupAt)}</p>
        {open && (
          <p className="tabular flex items-center gap-1 rounded-full bg-navy-800 px-3 py-1 text-sm" aria-label={t('offers.timeLeft', { time: formatCountdown(left) })}>
            <Clock className="h-4 w-4 text-gold" aria-hidden />
            {formatCountdown(left)}
          </p>
        )}
      </div>
      {offer.ride.type === 'SAME_DAY' && <p className="mt-1 text-sm font-medium text-warning">{t('offers.sameDay')}</p>}
      <ul className="mt-3 space-y-2">
        <li className="flex gap-2">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-label={t('offers.from')} />
          {offer.ride.pickupAddress}
        </li>
        <li className="flex gap-2">
          <Flag className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-label={t('offers.to')} />
          {offer.ride.dropoffAddress}
        </li>
        <li className="flex gap-2 text-on-dark-muted">
          <Users className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          {t('offers.passengers', { count: offer.ride.passengers })} · {offer.ride.categoryName}
        </li>
      </ul>
      {open ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="ghost" disabled={busy} onClick={onDecline}>
            {decline.isPending ? t('offers.declining') : t('offers.decline')}
          </Button>
          <Button disabled={busy} onClick={onAccept}>
            {accept.isPending ? t('offers.accepting') : t('offers.accept')}
          </Button>
        </div>
      ) : (
        <p role="status" className="mt-4 font-medium">
          {message ?? t('offers.gone')}
        </p>
      )}
    </Card>
  );
}
