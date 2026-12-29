import { useTranslation } from 'react-i18next';
import { useDriverRidesList } from '@eul/api-client';
import { BackLink } from '@/shared/back-link';
import { Button } from '@/shared/ui';
import { RideListItem } from './ride-list-item';

/** Completed rides of the last 30 days. */
export function HistoryScreen() {
  const { t } = useTranslation();
  const rides = useDriverRidesList({ scope: 'past' });
  return (
    <main className="mx-auto max-w-md space-y-4 px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink />
      <h1 className="font-display text-2xl font-semibold">{t('rides.historyTitle')}</h1>
      {rides.isPending && <div className="h-40 animate-pulse rounded-xl bg-navy-800" aria-busy="true" />}
      {rides.isError && (
        <div className="space-y-3">
          <p role="alert">{t('rides.loadFailed')}</p>
          <Button variant="ghost" onClick={() => void rides.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {rides.data?.length === 0 && <p className="text-on-dark-muted">{t('rides.noHistory')}</p>}
      {rides.data && rides.data.length > 0 && (
        <ul className="space-y-2">
          {rides.data.map((r) => (
            <RideListItem key={r.bookingId} ride={r} />
          ))}
        </ul>
      )}
    </main>
  );
}
