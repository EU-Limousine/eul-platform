import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/features/auth/can';
import { copenhagenToday, formatDateTime, formatLongDate, formatMoney } from '@/shared/lib/format';
import { openPicker } from '@/shared/lib/open-picker';
import { formatPercent } from '@/shared/lib/percent';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { Modal } from '@/shared/ui/modal';
import { ErrorState, SkeletonRows, errorMessage } from '@/shared/ui/states';
import { useDeleteStatement, useMarkPaid, useStatement } from './api';

/** One payout statement: every ride with its split, where to pay, and "Mark paid" / "Delete draft". */
export function StatementDialog({ statementId, onClose }: { statementId: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const canWrite = useCan('payouts.write');
  const statement = useStatement(statementId);
  const markPaid = useMarkPaid();
  const remove = useDeleteStatement();
  const [paidOn, setPaidOn] = useState(copenhagenToday());
  const [paymentReference, setPaymentReference] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setPaidOn(copenhagenToday());
    setPaymentReference('');
  }, [statementId]);

  const s = statement.data;
  const busy = markPaid.isPending || remove.isPending;

  const pay = () => {
    if (!s) return;
    setError(null);
    markPaid.mutate(
      { id: s.id, data: { paidOn, paymentReference: paymentReference.trim() || undefined } },
      { onError: (e) => setError(errorMessage(e, t('common.saveError'))) },
    );
  };
  const del = () => {
    if (!s || !window.confirm(t('payouts.deleteConfirm', { reference: s.reference }))) return;
    setError(null);
    remove.mutate({ id: s.id }, { onSuccess: onClose, onError: (e) => setError(errorMessage(e, t('common.saveError'))) });
  };

  return (
    <Modal
      open={!!statementId}
      onOpenChange={(open) => !open && onClose()}
      title={s ? `${s.reference} · ${s.payeeName}` : t('payouts.statement')}
      width="w-[min(900px,96vw)]"
      footer={<SecondaryButton onClick={onClose}>{t('common.close')}</SecondaryButton>}
    >
      {statement.isPending ? (
        <SkeletonRows rows={5} />
      ) : statement.isError || !s ? (
        <ErrorState error={statement.error} onRetry={() => void statement.refetch()} />
      ) : (
        <div className="space-y-4 text-sm">
          <FormAlert message={error} />
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <Row label={t('payouts.payee')}>{s.payeeName} · {t(`payouts.payeeTypes.${s.payeeType}`)}</Row>
            <Row label={t('payouts.periodLabel')}>{formatLongDate(s.periodStart)} – {formatLongDate(s.periodEnd)}</Row>
            <Row label={t('payouts.commissionRate')}>{formatPercent(s.commissionBps)}</Row>
            <Row label={t('payouts.bankAccount')}>{s.bankAccount ?? t('payouts.noBank')}</Row>
            <Row label={t('payouts.statusLabel')}>
              {t(`payouts.status.${s.status}`)}
              {s.paidAt ? ` · ${formatDateTime(s.paidAt)}` : ''}
              {s.paymentReference ? ` · ${s.paymentReference}` : ''}
            </Row>
          </dl>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-3 font-medium">{t('earnings.completed')}</th>
                  <th className="py-2 pr-3 font-medium">{t('earnings.ride')}</th>
                  <th className="py-2 pr-3 font-medium">{t('earnings.driver')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('earnings.rideValue')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('earnings.commission')}</th>
                  <th className="py-2 text-right font-medium">{t('earnings.payout')}</th>
                </tr>
              </thead>
              <tbody>
                {s.lines.map((l) => (
                  <tr key={l.bookingId} className="border-b border-border">
                    <td className="py-1.5 pr-3 tabular-nums">{formatDateTime(l.completedAt)}</td>
                    <td className="py-1.5 pr-3">
                      <span className="font-medium">{l.reference}</span>
                      <div className="max-w-[30ch] truncate text-xs text-text-muted">{l.pickupAddress} → {l.dropoffAddress}</div>
                    </td>
                    <td className="py-1.5 pr-3">{l.driverName}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(l.rideAmountMinor, s.currency)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{formatMoney(l.commissionMinor, s.currency)}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatMoney(l.payoutMinor, s.currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="font-semibold">
                <tr>
                  <td className="py-2 pr-3" colSpan={3}>{t('payouts.total', { count: s.rideCount })}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(s.grossMinor, s.currency)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(s.commissionMinor, s.currency)}</td>
                  <td className="py-2 text-right tabular-nums">{formatMoney(s.payoutMinor, s.currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {canWrite && s.status === 'DRAFT' && (
            <div className="space-y-3 rounded-control border border-border p-4">
              <p className="font-medium">{t('payouts.payTitle', { amount: formatMoney(s.payoutMinor, s.currency) })}</p>
              <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                <FormField label={t('payouts.paidOn')} htmlFor="paid-on">
                  <input id="paid-on" type="date" className={inputClass} value={paidOn} max={copenhagenToday()} onClick={openPicker} onChange={(e) => setPaidOn(e.target.value)} />
                </FormField>
                <FormField label={t('payouts.paymentReference')} htmlFor="pay-ref" hint={t('payouts.paymentReferenceHint')}>
                  <input id="pay-ref" className={inputClass} maxLength={120} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} />
                </FormField>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <button type="button" disabled={busy} onClick={del} className="text-sm text-danger underline-offset-2 hover:underline disabled:opacity-50">
                  {t('payouts.deleteDraft')}
                </button>
                <PrimaryButton disabled={busy || !paidOn} onClick={pay}>
                  {markPaid.isPending ? t('common.saving') : t('payouts.markPaid')}
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
