import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StatementStatus } from '@eul/api-client';
import { formatLongDate, formatMoney } from '@/shared/lib/format';
import { Card } from '@/shared/ui/card';
import { Pagination } from '@/shared/ui/pagination';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useStatements } from './api';
import { StatementDialog } from './statement-dialog';

const PAGE_SIZE = 20;

/** Payout statements, newest first: all of them, or one driver's or partner's. */
export function StatementsCard({ filter = {} }: { filter?: { driverId?: string; partnerId?: string } }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<StatementStatus | undefined>();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const statements = useStatements({ ...filter, status, page, pageSize: PAGE_SIZE });
  const showPayee = !filter.driverId && !filter.partnerId;

  return (
    <Card
      title={t('payouts.statements')}
      actions={
        <select
          aria-label={t('payouts.statusLabel')}
          className="rounded-control border border-border bg-surface px-2 py-1.5 text-sm"
          value={status ?? ''}
          onChange={(e) => {
            setStatus((e.target.value || undefined) as StatementStatus | undefined);
            setPage(1);
          }}
        >
          <option value="">{t('payouts.allStatuses')}</option>
          <option value="DRAFT">{t('payouts.status.DRAFT')}</option>
          <option value="PAID">{t('payouts.status.PAID')}</option>
        </select>
      }
    >
      {statements.isPending ? (
        <SkeletonRows rows={4} />
      ) : statements.isError ? (
        <ErrorState error={statements.error} onRetry={() => void statements.refetch()} />
      ) : statements.data.items.length === 0 ? (
        <EmptyState message={t('payouts.noStatements')} />
      ) : (
        <>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-text-muted">
              <tr className="border-b border-border">
                <th className="py-2 pr-4 font-medium">{t('payouts.reference')}</th>
                {showPayee && <th className="py-2 pr-4 font-medium">{t('payouts.payee')}</th>}
                <th className="py-2 pr-4 font-medium">{t('payouts.periodLabel')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('earnings.rides')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('earnings.payout')}</th>
                <th className="py-2 font-medium">{t('payouts.statusLabel')}</th>
              </tr>
            </thead>
            <tbody>
              {statements.data.items.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="py-2.5 pr-4">
                    <button type="button" onClick={() => setOpen(s.id)} className="font-medium underline-offset-2 hover:underline">
                      {s.reference}
                    </button>
                  </td>
                  {showPayee && (
                    <td className="py-2.5 pr-4">
                      {s.payeeName}
                      <div className="text-xs text-text-muted">{t(`payouts.payeeTypes.${s.payeeType}`)}</div>
                    </td>
                  )}
                  <td className="py-2.5 pr-4 text-xs">{formatLongDate(s.periodStart)} – {formatLongDate(s.periodEnd)}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{s.rideCount}</td>
                  <td className="py-2.5 pr-4 text-right font-medium tabular-nums">{formatMoney(s.payoutMinor, s.currency)}</td>
                  <td className="py-2.5">
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${s.status === 'PAID' ? 'border-success/40 bg-success-bg' : 'border-border'}`}>
                      {t(`payouts.status.${s.status}`)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination page={statements.data.page} pageSize={statements.data.pageSize} total={statements.data.total} onPage={setPage} />
        </>
      )}
      <StatementDialog statementId={open} onClose={() => setOpen(null)} />
    </Card>
  );
}
