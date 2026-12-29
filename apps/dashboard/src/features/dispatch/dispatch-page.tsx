import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Card } from '@/shared/ui/card';
import { PageTitle } from '@/shared/ui/page-title';
import { ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useDispatchSettings } from './api';
import { AutoDispatchCard } from './auto-dispatch-card';
import { OnDutyCard } from './on-duty-card';
import { DispatchSettingsForm } from './settings-form';

/** Dispatch: the automatic-dispatch switch, how offers go out, and who is on duty (docs/dispatch.md). */
export function DispatchPage() {
  const { t } = useTranslation();
  const settings = useDispatchSettings();
  return (
    <section className="space-y-5">
      <PageTitle>{t('nav.dispatch')}</PageTitle>
      {settings.isPending ? (
        <SkeletonRows rows={6} />
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <>
          <AutoDispatchCard settings={settings.data} />
          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            <DispatchSettingsForm settings={settings.data} />
            <div className="space-y-5">
              <OnDutyCard />
              <Card title={t('dispatch.howTitle')}>
                <ol className="list-decimal space-y-2 pl-5 text-sm text-text-muted">
                  <li>{t('dispatch.how1')}</li>
                  <li>{t('dispatch.how2')}</li>
                  <li>{t('dispatch.how3')}</li>
                  <li>
                    {t('dispatch.how4')}{' '}
                    <Link to="/bookings" search={{ tab: 'attention' }} className="font-medium text-text underline-offset-2 hover:underline">
                      {t('alerts.needsAttention')}
                    </Link>
                  </li>
                </ol>
              </Card>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
