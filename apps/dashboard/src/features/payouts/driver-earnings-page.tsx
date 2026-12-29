import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/features/auth/can';
import { formatPercent } from '@/shared/lib/percent';
import { Card, Field } from '@/shared/ui/card';
import { ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useDriver } from './api';
import { EarningsCard } from './earnings-card';
import { StatementsCard } from './statements-card';

/** One driver: who they drive for, their commission terms, completed rides and earnings per period. */
export function DriverEarningsPage({ driverId }: { driverId: string }) {
  const { t } = useTranslation();
  const driver = useDriver(driverId);
  const canPayouts = useCan('payouts.read');

  return (
    <section className="space-y-5">
      <Link to="/drivers" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
        <ArrowLeft size={16} aria-hidden /> {t('drivers.backToList')}
      </Link>
      {driver.isPending ? (
        <SkeletonRows rows={6} />
      ) : driver.isError ? (
        <ErrorState error={driver.error} onRetry={() => void driver.refetch()} />
      ) : (
        <>
          <h1 className="font-display text-2xl font-semibold text-text">{driver.data.name}</h1>
          <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
            <div className="space-y-5">
              {canPayouts ? (
                <>
                  <EarningsCard source={{ driverId }} showDriver={false} />
                  {!driver.data.partnerId && driver.data.driverType === 'CONTRACTOR' && <StatementsCard filter={{ driverId }} />}
                </>
              ) : (
                <p className="text-sm text-text-muted">{t('earnings.noAccess')}</p>
              )}
            </div>
            <Card title={t('earnings.terms')}>
              <dl>
                <Field label={t('drivers.fields.type')}>{t(`drivers.types.${driver.data.driverType}`)}</Field>
                <Field label={t('drivers.fields.partner')}>
                  {driver.data.partnerId ? (
                    <Link to="/partners/$partnerId" params={{ partnerId: driver.data.partnerId }} className="underline-offset-2 hover:underline">
                      {driver.data.partnerName}
                    </Link>
                  ) : (
                    t('drivers.noPartner')
                  )}
                </Field>
                <Field label={t('earnings.paidTo')}>
                  {driver.data.partnerId
                    ? t('earnings.paidToPartner')
                    : driver.data.driverType === 'CONTRACTOR'
                      ? t('earnings.paidToDriver')
                      : t('earnings.salary')}
                </Field>
                {!driver.data.partnerId && driver.data.driverType === 'CONTRACTOR' && (
                  <>
                    <Field label={t('drivers.fields.commission')}>
                      {typeof driver.data.commissionBps === 'number' ? formatPercent(driver.data.commissionBps) : t('payouts.notSet')}
                    </Field>
                    <Field label={t('drivers.fields.settlementPeriod')}>{t(`payouts.periods.${driver.data.settlementPeriod}`)}</Field>
                    {canPayouts && <Field label={t('drivers.fields.bankAccount')}>{driver.data.bankAccount ?? '—'}</Field>}
                  </>
                )}
                <Field label={t('drivers.fields.vehicle')}>
                  {driver.data.vehicle ? `${driver.data.vehicle.make} ${driver.data.vehicle.model} · ${driver.data.vehicle.plate}` : '—'}
                </Field>
              </dl>
              <p className="mt-3 text-xs text-text-muted">{t('earnings.shiftsLater')}</p>
            </Card>
          </div>
        </>
      )}
    </section>
  );
}
