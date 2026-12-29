import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { copenhagenToday, formatDateTime, formatMoney } from '@/shared/lib/format';
import { Card } from '@/shared/ui/card';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useEarnings, type EarningsSource } from './api';
import { PeriodPicker } from './period-picker';
import { presetPeriod, type Period } from './periods';

/**
 * Completed rides in a period with what they earned: totals per currency (rides, ride value, our
 * commission, payout, already paid) and the rides themselves, for one driver or one partner company.
 */
export function EarningsCard({ source, showDriver }: { source: EarningsSource; showDriver: boolean }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>(() => presetPeriod('thisWeek', copenhagenToday()));
  const earnings = useEarnings(source, period);

  return (
    <Card title={t('earnings.title')}>
      <div className="mb-4">
        <PeriodPicker value={period} onChange={setPeriod} idPrefix="earnings" />
      </div>
      {earnings.isPending ? (
        <SkeletonRows rows={4} />
      ) : earnings.isError || !earnings.data ? (
        <ErrorState error={earnings.error} onRetry={() => void earnings.refetch()} />
      ) : earnings.data.rides.length === 0 ? (
        <EmptyState message={t('earnings.empty')} />
      ) : (
        <div className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-5">
            {earnings.data.totals.map((tot) => (
              <div key={tot.currency} className="contents">
                <Stat label={t('earnings.rides')} value={String(tot.rideCount)} />
                <Stat label={t('earnings.rideValue')} value={formatMoney(tot.grossMinor, tot.currency)} />
                <Stat label={t('earnings.commission')} value={formatMoney(tot.commissionMinor, tot.currency)} />
                <Stat label={t('earnings.payout')} value={formatMoney(tot.payoutMinor, tot.currency)} strong />
                <Stat label={t('earnings.paid')} value={formatMoney(tot.paidMinor, tot.currency)} />
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t('earnings.completed')}</th>
                  <th className="py-2 pr-4 font-medium">{t('earnings.ride')}</th>
                  {showDriver && <th className="py-2 pr-4 font-medium">{t('earnings.driver')}</th>}
                  <th className="py-2 pr-4 text-right font-medium">{t('earnings.rideValue')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('earnings.commission')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('earnings.payout')}</th>
                  <th className="py-2 font-medium">{t('earnings.statement')}</th>
                </tr>
              </thead>
              <tbody>
                {earnings.data.rides.map((r) => (
                  <tr key={r.bookingId} className="border-b border-border last:border-0">
                    <td className="py-2 pr-4 tabular-nums">{formatDateTime(r.completedAt)}</td>
                    <td className="py-2 pr-4">
                      <Link to="/bookings/$bookingId" params={{ bookingId: r.bookingId }} className="font-medium underline-offset-2 hover:underline">
                        {r.reference}
                      </Link>
                      <div className="max-w-[28ch] truncate text-xs text-text-muted">{r.pickupAddress} → {r.dropoffAddress}</div>
                    </td>
                    {showDriver && <td className="py-2 pr-4">{r.driverName}</td>}
                    <td className="py-2 pr-4 text-right tabular-nums">{formatMoney(r.rideAmountMinor, r.currency)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{typeof r.commissionMinor === 'number' ? formatMoney(r.commissionMinor, r.currency) : '—'}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{typeof r.payoutMinor === 'number' ? formatMoney(r.payoutMinor, r.currency) : t('earnings.noShare')}</td>
                    <td className="py-2 text-xs">
                      {r.statementReference ? `${r.statementReference} · ${t(`payouts.status.${r.statementStatus ?? 'DRAFT'}`)}` : t('earnings.unsettled')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-text-muted">{t('earnings.hint')}</p>
        </div>
      )}
    </Card>
  );
}

function Stat({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-control border border-border px-3 py-2">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className={`tabular-nums ${strong ? 'text-lg font-semibold' : 'font-medium'}`}>{value}</dd>
    </div>
  );
}
