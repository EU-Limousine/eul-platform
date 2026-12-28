import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/features/auth/can';
import type { ListSearch } from '@/shared/lib/list-search';
import { Card } from '@/shared/ui/card';
import { PrimaryButton, YesNo } from '@/shared/ui/form';
import { PageTitle } from '@/shared/ui/page-title';
import { Pagination } from '@/shared/ui/pagination';
import { SearchInput } from '@/shared/ui/search-input';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useCompanies } from './api';
import { CompanyFormDialog } from './company-form-dialog';
import { formatDiscount } from './company-format';

const PAGE_SIZE = 25;

/** Business clients: hotels, companies and agencies that book on agreed terms. */
export function CompaniesPage({ search }: { search: ListSearch }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canWrite = useCan('companies.write');
  const companies = useCompanies({ search: search.q, page: search.page ?? 1, pageSize: PAGE_SIZE });
  const [dialogOpen, setDialogOpen] = useState(false);

  const update = useCallback(
    (next: ListSearch) => void navigate({ to: '/companies', search: (prev: ListSearch) => ({ ...prev, ...next }) }),
    [navigate],
  );

  // ?new=true (command menu) opens the add dialog once, then leaves the URL clean.
  useEffect(() => {
    if (!search.new) return;
    if (canWrite) setDialogOpen(true);
    void navigate({ to: '/companies', search: (prev: ListSearch) => ({ ...prev, new: undefined }), replace: true });
  }, [search.new, canWrite, navigate]);

  return (
    <section className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <PageTitle>{t('companies.title')}</PageTitle>
          <p className="mt-1 text-sm text-text-muted">{t('companies.intro')}</p>
        </div>
        {canWrite && (
          <PrimaryButton onClick={() => setDialogOpen(true)}>
            <Plus size={16} aria-hidden /> {t('companies.add')}
          </PrimaryButton>
        )}
      </div>

      <Card
        actions={
          <SearchInput value={search.q} onChange={(q) => update({ q, page: undefined })} label={t('companies.search')} placeholder={t('companies.searchPlaceholder')} />
        }
      >
        {companies.isPending ? (
          <SkeletonRows />
        ) : companies.isError ? (
          <ErrorState error={companies.error} onRetry={() => void companies.refetch()} />
        ) : companies.data.items.length === 0 ? (
          <EmptyState message={search.q ? t('companies.noMatch') : t('companies.empty')} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-text-muted">
                  <tr className="border-b border-border">
                    <th className="py-2 pr-4 font-medium">{t('companies.fields.name')}</th>
                    <th className="py-2 pr-4 font-medium">{t('companies.fields.billingMode')}</th>
                    <th className="py-2 pr-4 text-right font-medium">{t('companies.fields.discount')}</th>
                    <th className="py-2 pr-4 text-right font-medium">{t('companies.rides')}</th>
                    <th className="py-2 pr-4 text-right font-medium">{t('companies.openRequests')}</th>
                    <th className="py-2 font-medium">{t('companies.fields.active')}</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.data.items.map((c) => (
                    <tr key={c.id} className="border-b border-border last:border-0 hover:bg-canvas">
                      <td className="py-2.5 pr-4">
                        <Link to="/companies/$companyId" params={{ companyId: c.id }} className="font-medium underline-offset-2 hover:underline">
                          {c.name}
                        </Link>
                        <div className="text-xs text-text-muted">{c.contactName ?? c.billingEmail}</div>
                      </td>
                      <td className="py-2.5 pr-4">{t(`companies.billingModes.${c.billingMode}`)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{formatDiscount(c.discountBps)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{c.bookingCount}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{c.openEnquiryCount || <span className="text-text-muted">0</span>}</td>
                      <td className="py-2.5"><YesNo value={c.isActive} yes={t('common.active')} no={t('common.inactive')} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={companies.data.page} pageSize={companies.data.pageSize} total={companies.data.total} onPage={(page) => update({ page })} />
          </>
        )}
      </Card>

      <CompanyFormDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </section>
  );
}
