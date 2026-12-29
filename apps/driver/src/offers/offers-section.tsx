import { useTranslation } from 'react-i18next';
import { useDriverRidesOffers } from '@eul/api-client';
import { clockOffset } from '@/shared/time';
import { Button } from '@/shared/ui';
import { OfferCard } from './offer-card';

/** Open offers for an on-duty driver. Push makes them appear at once; polling is the fallback. */
export function OffersSection({ onDuty }: { onDuty: boolean }) {
  const { t } = useTranslation();
  const offers = useDriverRidesOffers({ query: { enabled: onDuty, refetchInterval: 15_000 } });
  if (!onDuty) return null;

  if (offers.isPending) return <div className="h-24 animate-pulse rounded-xl bg-navy-800" aria-busy="true" />;
  if (offers.isError) {
    return (
      <div className="rounded-xl border border-navy-700 p-5 text-center">
        <p role="alert">{t('offers.loadFailed')}</p>
        <Button className="mt-3" variant="ghost" onClick={() => void offers.refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }
  const offset = clockOffset(offers.data.serverTime, offers.dataUpdatedAt);
  return (
    <section aria-labelledby="offers-title" className="space-y-3">
      <h2 id="offers-title" className="text-lg font-semibold">
        {t('offers.title')}
      </h2>
      {offers.data.offers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-navy-700 p-5 text-on-dark-muted">{t('offers.none')}</p>
      ) : (
        <div aria-live="polite" className="space-y-3">
          {offers.data.offers.map((o) => (
            <OfferCard key={o.id} offer={o} offsetMs={offset} />
          ))}
        </div>
      )}
    </section>
  );
}
