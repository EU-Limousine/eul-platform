import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/features/auth/can';
import type { ListSearch } from '@/shared/lib/list-search';
import { formatPercent } from '@/shared/lib/percent';
import { Card } from '@/shared/ui/card';
import { PrimaryButton, YesNo } from '@/shared/ui/form';
import { PageTitle } from '@/shared/ui/page-title';
import { Pagination } from '@/shared/ui/pagination';
import { SearchInput } from '@/shared/ui/search-input';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { usePartners } from './api';
import { PartnerFormDialog } from './partner-form-dialog';

const PAGE_SIZE = 25;

/** Partner companies that supply drivers and cars and are paid per completed ride. */
export function PartnersPage({ search }: { search: ListSearch }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canWrite = useCan('partners.write');
  const partners = usePartners({ search: search.q, page: search.page ?? 1, pageSize: PAGE_SIZE });
  const [dialogOpen, setDialogOpen] = useState(false);

  const update = useCallback(
    (next: ListSearch) => void navigate({ to: '/partners', search: (prev: ListSearch) => ({ ...prev, ...next }) }),
    [navigate],
  );

  useEffect(() => {
    if (!search.new) return;
    if (canWrite) setDialogOpen(true);
    void navigate({ to: '/partners', search: (prev: ListSearch) => ({ ...prev, new: undefined }), replace: true });
  }, [search.new, canWrite, navigate]);

  return (
    <section className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <PageTitle>{t('partners.title')}</PageTitle>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">{t('partners.intro')}</p>
        </div>
        {canWrite && (
          <PrimaryButton onClick={() => setDialogOpen(true)}>
            <Plus size={16} aria-hidden /> {t('partners.add')}
          </PrimaryButton>
        )}
      </div>

      <Card actions={<SearchInput value={search.q} onChange={(q) => update({ q, page: undefined })} label={t('partners.search')} placeholder={t('partners.searchPlaceholder')} />}>
        {partners.isPending ? (
          <SkeletonRows />
        ) : partners.isError ? (
          <ErrorState error={partners.error} onRetry={() => void partners.refetch()} />
        ) : partners.data.items.length === 0 ? (
          <EmptyState message={t('partners.empty')} />
        ) : (
          <>
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t('partners.fields.name')}</th>
                  <th className="py-2 pr-4 font-medium">{t('partners.drivers')}</th>
                  <th className="py-2 pr-4 font-medium">{t('partners.vehicles')}</th>
                  <th className="py-2 pr-4 font-medium">{t('partners.fields.commission')}</th>
                  <th className="py-2 pr-4 font-medium">{t('partners.fields.settlementPeriod')}</th>
                  <th className="py-2 font-medium">{t('partners.fields.active')}</th>
                </tr>
              </thead>
              <tbody>
                {partners.data.items.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="py-2.5 pr-4">
                      <Link to="/partners/$partnerId" params={{ partnerId: p.id }} className="font-medium underline-offset-2 hover:underline">
                        {p.name}
                      </Link>
                      <div className="text-xs text-text-muted">{p.contactName ?? p.email}</div>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{p.driverCount}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{p.vehicleCount}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{formatPercent(p.commissionBps)}</td>
                    <td className="py-2.5 pr-4">{t(`payouts.periods.${p.settlementPeriod}`)}</td>
                    <td className="py-2.5"><YesNo value={p.isActive} yes={t('common.active')} no={t('common.inactive')} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={partners.data.page} pageSize={partners.data.pageSize} total={partners.data.total} onPage={(page) => update({ page })} />
          </>
        )}
      </Card>

      <PartnerFormDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </section>
  );
}
