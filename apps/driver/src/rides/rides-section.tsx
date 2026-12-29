import { useTranslation } from 'react-i18next';
import { useDriverRidesList } from '@eul/api-client';
import { navigate } from '@/shared/router';
import { Button } from '@/shared/ui';
import { RideListItem } from './ride-list-item';

/** The driver's accepted rides that are not finished yet, soonest first. */
export function RidesSection() {
  const { t } = useTranslation();
  const rides = useDriverRidesList({ scope: 'upcoming' }, { query: { refetchInterval: 60_000 } });
  return (
    <section aria-labelledby="rides-title" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="rides-title" className="text-lg font-semibold">
          {t('rides.title')}
        </h2>
        <button type="button" className="min-h-12 px-2 text-on-dark-muted underline-offset-4 hover:underline" onClick={() => navigate('/history')}>
          {t('rides.history')}
        </button>
      </div>
      {rides.isPending && <div className="h-20 animate-pulse rounded-xl bg-navy-800" aria-busy="true" />}
      {rides.isError && (
        <div className="rounded-xl border border-navy-700 p-5 text-center">
          <p role="alert">{t('rides.loadFailed')}</p>
          <Button className="mt-3" variant="ghost" onClick={() => void rides.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {rides.data?.length === 0 && <p className="rounded-xl border border-dashed border-navy-700 p-5 text-on-dark-muted">{t('rides.none')}</p>}
      {rides.data && rides.data.length > 0 && (
        <ul className="space-y-2">
          {rides.data.map((r) => (
            <RideListItem key={r.bookingId} ride={r} />
          ))}
        </ul>
      )}
    </section>
  );
}
