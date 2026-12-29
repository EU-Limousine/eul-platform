import { useQueryClient } from '@tanstack/react-query';
import { Car, LogOut, Power } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDriverAppMeQueryKey, useDriverAppMe, useDriverAppSetDuty } from '@eul/api-client';
import { logout } from '@/auth/session';
import { InstallCard } from '@/install/install-card';
import { OffersSection } from '@/offers/offers-section';
import { RidesSection } from '@/rides/rides-section';
import { PushCard } from '@/push/push-card';
import { errorMessage } from '@/shared/errors';
import { Button, Card } from '@/shared/ui';

/** Home: on/off duty, ride offers, the driver's rides, vehicle, notifications and install help. */
export function HomeScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const me = useDriverAppMe();
  const duty = useDriverAppSetDuty();
  const [error, setError] = useState<string | null>(null);

  if (me.isPending) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-5 py-6" aria-busy="true">
        <div className="h-8 w-2/3 animate-pulse rounded bg-navy-800" />
        <div className="h-40 animate-pulse rounded-xl bg-navy-800" />
      </main>
    );
  }
  if (me.isError) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-5 py-10 text-center">
        <p role="alert">{errorMessage(me.error, t('home.loadFailed'))}</p>
        <Button onClick={() => void me.refetch()}>{t('common.retry')}</Button>
        <Button variant="ghost" onClick={() => void logout().then(() => queryClient.clear())}>
          {t('home.logout')}
        </Button>
      </main>
    );
  }

  const driver = me.data;
  // No optimistic switch: the button shows what the API has saved.
  const toggle = () => {
    setError(null);
    duty.mutate(
      { data: { onDuty: !driver.onDuty } },
      {
        onSuccess: (next) => queryClient.setQueryData(getDriverAppMeQueryKey(), next),
        onError: (err) => setError(errorMessage(err, t('home.dutyFailed'))),
      },
    );
  };

  return (
    <main className="mx-auto max-w-md space-y-5 px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-on-dark-muted">{t('home.hello')}</p>
          <h1 className="font-display text-2xl font-semibold">{driver.name}</h1>
        </div>
        <button
          type="button"
          onClick={() => void logout().then(() => queryClient.clear())}
          className="flex min-h-12 items-center gap-2 rounded-full px-3 text-on-dark-muted hover:text-on-dark"
        >
          <LogOut className="h-5 w-5" aria-hidden />
          {t('home.logout')}
        </button>
      </header>

      <Card className={driver.onDuty ? 'border-success' : ''}>
        <p className="flex items-center gap-2 text-lg font-semibold" aria-live="polite">
          <span className={`inline-block h-3 w-3 rounded-full ${driver.onDuty ? 'bg-success' : 'bg-navy-600'}`} aria-hidden />
          {driver.onDuty ? t('home.onDuty') : t('home.offDuty')}
        </p>
        <p className="mt-1 text-on-dark-muted">{driver.onDuty ? t('home.onDutyHelp') : t('home.offDutyHelp')}</p>
        <Button className="mt-4" variant={driver.onDuty ? 'ghost' : 'primary'} disabled={duty.isPending} onClick={toggle}>
          <span className="inline-flex items-center gap-2">
            <Power className="h-5 w-5" aria-hidden />
            {duty.isPending ? t('home.saving') : driver.onDuty ? t('home.goOffDuty') : t('home.goOnDuty')}
          </span>
        </Button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[#ff9b9e]">
            {error}
          </p>
        )}
      </Card>

      <OffersSection onDuty={driver.onDuty} />

      <RidesSection />

      <Card>
        <h2 className="flex items-center gap-2 font-semibold">
          <Car className="h-5 w-5 text-gold" aria-hidden />
          {t('home.vehicle')}
        </h2>
        {driver.vehicle ? (
          <p className="mt-1">
            {driver.vehicle.make} {driver.vehicle.model} · <span className="tabular">{driver.vehicle.plate}</span>
            <span className="block text-sm text-on-dark-muted">{driver.vehicle.categoryName}</span>
          </p>
        ) : (
          <p className="mt-1 text-on-dark-muted">{t('home.noVehicle')}</p>
        )}
        {driver.partnerName && <p className="mt-2 text-sm text-on-dark-muted">{t('home.partner', { name: driver.partnerName })}</p>}
      </Card>

      <PushCard />

      <InstallCard />
    </main>
  );
}
