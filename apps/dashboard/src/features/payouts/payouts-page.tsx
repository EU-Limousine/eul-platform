import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PayeePreviewDto, SettlementPeriod } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { copenhagenToday, formatMoney } from '@/shared/lib/format';
import { formatPercent } from '@/shared/lib/percent';
import { Card } from '@/shared/ui/card';
import { FormAlert, PrimaryButton } from '@/shared/ui/form';
import { PageTitle } from '@/shared/ui/page-title';
import { EmptyState, ErrorState, SkeletonRows, errorMessage } from '@/shared/ui/states';
import { useCreateStatements, usePayoutPreview } from './api';
import { PERIODS } from './partner-form-dialog';
import { PeriodPicker } from './period-picker';
import { lastFinishedPeriod, type Period } from './periods';
import { StatementsCard } from './statements-card';

/**
 * Payouts: pick a period (and which payees: weekly, 2-weekly, monthly), see what each contract driver
 * and partner company earned from completed rides that are not on a statement yet, then create the
 * statements. Pay by bank, then "Mark paid" on each statement.
 */
export function PayoutsPage() {
  const { t } = useTranslation();
  const canWrite = useCan('payouts.write');
  const [settlement, setSettlement] = useState<SettlementPeriod>('WEEKLY');
  const [period, setPeriod] = useState<Period>(() => lastFinishedPeriod('WEEKLY', copenhagenToday()));
  const preview = usePayoutPreview({ ...period, settlementPeriod: settlement });
  const create = useCreateStatements();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const chooseSettlement = (s: SettlementPeriod) => {
    setSettlement(s);
    setPeriod(lastFinishedPeriod(s, copenhagenToday()));
  };

  const rows = preview.data ?? [];
  const ready = rows.filter((r) => typeof r.commissionBps === 'number');
  const missing = rows.filter((r) => typeof r.commissionBps !== 'number');

  const createAll = () => {
    setError(null);
    setMessage(null);
    create.mutate(
      { data: { ...period, settlementPeriod: settlement } },
      {
        onSuccess: (made) => setMessage(t('payouts.created', { count: made.length })),
        onError: (e) => setError(errorMessage(e, t('common.saveError'))),
      },
    );
  };

  return (
    <section className="space-y-5">
      <div>
        <PageTitle>{t('payouts.title')}</PageTitle>
        <p className="mt-1 max-w-3xl text-sm text-text-muted">{t('payouts.intro')}</p>
      </div>

      <Card title={t('payouts.toPay')}>
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('payouts.settledLabel')}>
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={settlement === p}
                onClick={() => chooseSettlement(p)}
                className={`rounded-control border px-3 py-1.5 text-sm ${settlement === p ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}
              >
                {t(`payouts.settled.${p}`)}
              </button>
            ))}
          </div>
          <PeriodPicker value={period} onChange={setPeriod} idPrefix="payouts" />
        </div>

        <FormAlert message={error} />
        {message && <p role="status" className="mb-3 text-sm text-success">{message}</p>}

        {preview.isPending ? (
          <SkeletonRows rows={4} />
        ) : preview.isError ? (
          <ErrorState error={preview.error} onRetry={() => void preview.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState message={t('payouts.nothingToPay')} />
        ) : (
          <div className="space-y-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t('payouts.payee')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('earnings.rides')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('earnings.rideValue')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('payouts.commissionRate')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('earnings.commission')}</th>
                  <th className="py-2 text-right font-medium">{t('earnings.payout')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <PreviewRow key={`${r.payeeType}:${r.payeeId}:${r.currency}`} row={r} />
                ))}
              </tbody>
            </table>
            {missing.length > 0 && (
              <p className="flex items-start gap-2 text-sm text-warning">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {t('payouts.missingRate', { count: missing.length })}
              </p>
            )}
            {canWrite && ready.length > 0 && (
              <div className="flex justify-end">
                <PrimaryButton disabled={create.isPending} onClick={createAll}>
                  {create.isPending ? t('common.saving') : t('payouts.createStatements', { count: ready.length })}
                </PrimaryButton>
              </div>
            )}
          </div>
        )}
      </Card>

      <StatementsCard />
    </section>
  );
}

function PreviewRow({ row: r }: { row: PayeePreviewDto }) {
  const { t } = useTranslation();
  const link =
    r.payeeType === 'PARTNER' ? (
      <Link to="/partners/$partnerId" params={{ partnerId: r.payeeId }} className="font-medium underline-offset-2 hover:underline">{r.name}</Link>
    ) : (
      <Link to="/drivers/$driverId" params={{ driverId: r.payeeId }} className="font-medium underline-offset-2 hover:underline">{r.name}</Link>
    );
  return (
    <tr className="border-b border-border last:border-0">
      <td className="py-2.5 pr-4">
        {link}
        <div className="text-xs text-text-muted">{t(`payouts.payeeTypes.${r.payeeType}`)}</div>
      </td>
      <td className="py-2.5 pr-4 text-right tabular-nums">{r.rideCount}</td>
      <td className="py-2.5 pr-4 text-right tabular-nums">{formatMoney(r.grossMinor, r.currency)}</td>
      <td className="py-2.5 pr-4 text-right tabular-nums">{typeof r.commissionBps === 'number' ? formatPercent(r.commissionBps) : <span className="text-warning">{t('payouts.notSet')}</span>}</td>
      <td className="py-2.5 pr-4 text-right tabular-nums">{typeof r.commissionMinor === 'number' ? formatMoney(r.commissionMinor, r.currency) : '—'}</td>
      <td className="py-2.5 text-right font-medium tabular-nums">{typeof r.payoutMinor === 'number' ? formatMoney(r.payoutMinor, r.currency) : '—'}</td>
    </tr>
  );
}
