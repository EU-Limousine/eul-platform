import { useTranslation } from 'react-i18next';
import { useDriverRidesOffer } from '@eul/api-client';
import { BackLink } from '@/shared/back-link';
import { errorMessage } from '@/shared/errors';
import { clockOffset } from '@/shared/time';
import { Button } from '@/shared/ui';
import { OfferCard } from './offer-card';

/** Opened from a notification: one offer, also when it is no longer available. */
export function OfferScreen({ id }: { id: string }) {
  const { t } = useTranslation();
  const offer = useDriverRidesOffer(id);
  return (
    <main className="mx-auto max-w-md space-y-4 px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink />
      <h1 className="font-display text-2xl font-semibold">{t('offers.oneTitle')}</h1>
      {offer.isPending && <div className="h-48 animate-pulse rounded-xl bg-navy-800" aria-busy="true" />}
      {offer.isError && (
        <div className="space-y-3">
          <p role="alert">{errorMessage(offer.error, t('offers.loadFailed'))}</p>
          <Button variant="ghost" onClick={() => void offer.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {offer.data && <OfferCard offer={offer.data.offer} offsetMs={clockOffset(offer.data.serverTime, offer.dataUpdatedAt)} />}
    </main>
  );
}
