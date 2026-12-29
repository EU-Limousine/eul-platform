import { useQueryClient } from '@tanstack/react-query';
import { Flag, MapPin, Navigation, Phone, Plane, StickyNote, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDriverRidesList, useDriverRidesStep, type DriverRideDto } from '@eul/api-client';
import { BackLink } from '@/shared/back-link';
import { errorMessage } from '@/shared/errors';
import { formatPickup } from '@/shared/time';
import { Button, Card } from '@/shared/ui';
import { directionsUrl, STATUS_LABEL, STEP_BUTTON, telUrl } from './ride-steps';

/** One accepted ride: passenger, addresses, navigation, and the next trip step. */
export function RideScreen({ id }: { id: string }) {
  const { t } = useTranslation();
  const upcoming = useDriverRidesList({ scope: 'upcoming' });
  const past = useDriverRidesList({ scope: 'past' }, { query: { enabled: upcoming.isSuccess && !upcoming.data.some((r) => r.bookingId === id) } });
  const ride = upcoming.data?.find((r) => r.bookingId === id) ?? past.data?.find((r) => r.bookingId === id);
  const loading = upcoming.isPending || (past.fetchStatus === 'fetching' && !ride);

  return (
    <main className="mx-auto max-w-md space-y-4 px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink />
      {loading && <div className="h-64 animate-pulse rounded-xl bg-navy-800" aria-busy="true" />}
      {upcoming.isError && (
        <div className="space-y-3">
          <p role="alert">{t('rides.loadFailed')}</p>
          <Button variant="ghost" onClick={() => void upcoming.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {!loading && !upcoming.isError && !ride && <p role="status">{t('rides.notFound')}</p>}
      {ride && <RideDetail ride={ride} />}
    </main>
  );
}

function RideDetail({ ride }: { ride: DriverRideDto }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const step = useDriverRidesStep();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = ride.nextStep ?? null;
  const target = ride.status === 'ASSIGNED' || ride.status === 'DRIVER_EN_ROUTE' ? { lat: ride.pickupLat, lng: ride.pickupLng } : { lat: ride.dropoffLat, lng: ride.dropoffLng };

  const record = () => {
    if (!next) return;
    if (next === 'COMPLETED' && !confirming) {
      setConfirming(true);
      return;
    }
    setError(null);
    step.mutate(
      { bookingId: ride.bookingId, data: { status: next } },
      {
        onSuccess: () => {
          setConfirming(false);
          void queryClient.invalidateQueries();
        },
        onError: (err) => {
          setError(errorMessage(err, t('rides.stepFailed')));
          void queryClient.invalidateQueries();
        },
      },
    );
  };

  return (
    <>
      <header>
        <p className="text-sm text-on-dark-muted" aria-live="polite">
          {t(STATUS_LABEL[ride.status] ?? 'rides.status.assigned')} · <span className="tabular">{ride.reference}</span>
        </p>
        <h1 className="font-display text-2xl font-semibold">{formatPickup(ride.pickupAt)}</h1>
      </header>

      <Card>
        <ul className="space-y-3">
          <li className="flex gap-2">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-label={t('offers.from')} />
            {ride.pickupAddress}
          </li>
          <li className="flex gap-2">
            <Flag className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-label={t('offers.to')} />
            {ride.dropoffAddress}
          </li>
          <li className="flex gap-2 text-on-dark-muted">
            <Users className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {t('offers.passengers', { count: ride.passengers })} · {ride.categoryName}
            {ride.vehiclePlate && <span className="tabular"> · {ride.vehiclePlate}</span>}
          </li>
          {ride.flightNumber && (
            <li className="flex gap-2">
              <Plane className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden />
              {t('rides.flight', { flight: ride.flightNumber })}
            </li>
          )}
          {ride.notes && (
            <li className="flex gap-2">
              <StickyNote className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden />
              <span className="whitespace-pre-line">{ride.notes}</span>
            </li>
          )}
        </ul>
        {ride.status !== 'COMPLETED' && (
          <a
            href={directionsUrl(target.lat, target.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full border border-navy-600 px-5 hover:bg-navy-800"
          >
            <Navigation className="h-5 w-5" aria-hidden />
            {ride.status === 'ASSIGNED' || ride.status === 'DRIVER_EN_ROUTE' ? t('rides.navigatePickup') : t('rides.navigateDropoff')}
          </a>
        )}
      </Card>

      {(ride.passengerName || ride.passengerPhone) && (
        <Card>
          <h2 className="font-semibold">{t('rides.passenger')}</h2>
          {ride.passengerName && <p className="mt-1">{ride.passengerName}</p>}
          {ride.passengerPhone && ride.status !== 'COMPLETED' && (
            <a href={telUrl(ride.passengerPhone)} className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full border border-navy-600 px-5 hover:bg-navy-800">
              <Phone className="h-5 w-5" aria-hidden />
              {t('rides.call', { phone: ride.passengerPhone })}
            </a>
          )}
        </Card>
      )}

      {next && (
        <div className="space-y-3">
          {confirming && <p role="alert">{t('rides.confirmComplete')}</p>}
          <Button disabled={step.isPending} onClick={record}>
            {step.isPending ? t('home.saving') : confirming ? t('rides.confirmYes') : t(STEP_BUTTON[next] ?? 'rides.step.complete')}
          </Button>
          {confirming && (
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {t('rides.confirmNo')}
            </Button>
          )}
          {error && (
            <p role="alert" className="text-sm text-[#ff9b9e]">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
