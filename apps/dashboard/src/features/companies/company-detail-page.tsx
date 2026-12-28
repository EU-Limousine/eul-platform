import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, CalendarPlus, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CompanyDto } from '@eul/api-client';
import { Can, useCan } from '@/features/auth/can';
import { formatDate, formatDateTime, formatMoney, formatTime, mailtoAddress } from '@/shared/lib/format';
import { Card, Field } from '@/shared/ui/card';
import { SecondaryButton, YesNo } from '@/shared/ui/form';
import { Pagination } from '@/shared/ui/pagination';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useCompany, useCompanyRequests, useCompanyRides } from './api';
import { CompanyFormDialog } from './company-form-dialog';
import { formatDiscount } from './company-format';
import { PortalUsersCard } from './portal-users-card';

/** One business client: agreed terms, its rides and its requests. */
export function CompanyDetailPage({ companyId }: { companyId: string }) {
  const { t } = useTranslation();
  const company = useCompany(companyId);
  const [editOpen, setEditOpen] = useState(false);

  return (
    <section className="space-y-5">
      <Link to="/companies" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
        <ArrowLeft size={16} aria-hidden /> {t('companies.backToList')}
      </Link>

      {company.isPending ? (
        <SkeletonRows rows={8} />
      ) : company.isError ? (
        <ErrorState error={company.error} onRetry={() => void company.refetch()} />
      ) : (
        <>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="font-display text-2xl font-semibold text-text">{company.data.name}</h1>
              <YesNo value={company.data.isActive} yes={t('common.active')} no={t('common.inactive')} />
            </div>
            <div className="flex flex-wrap gap-3">
              <Can permission="companies.write">
                <SecondaryButton onClick={() => setEditOpen(true)}>
                  <Pencil size={16} aria-hidden /> {t('companies.edit')}
                </SecondaryButton>
              </Can>
              {company.data.isActive && (
                <Can permission="bookings.write">
                  <Link
                    to="/companies/$companyId/book"
                    params={{ companyId }}
                    className="inline-flex items-center gap-2 rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                  >
                    <CalendarPlus size={16} aria-hidden /> {t('companies.bookRides')}
                  </Link>
                </Can>
              )}
            </div>
          </header>

          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              <RidesCard companyId={companyId} companyName={company.data.name} />
              <RequestsCard companyId={companyId} />
              <PortalUsersCard companyId={companyId} companyActive={company.data.isActive} />
            </div>
            <div className="space-y-5">
              <TermsCard company={company.data} />
              <ContactCard company={company.data} />
            </div>
          </div>

          <CompanyFormDialog open={editOpen} onOpenChange={setEditOpen} company={company.data} />
        </>
      )}
    </section>
  );
}

function TermsCard({ company: c }: { company: CompanyDto }) {
  const { t } = useTranslation();
  return (
    <Card title={t('companies.terms')}>
      <dl>
        <Field label={t('companies.fields.billingMode')}>{t(`companies.billingModes.${c.billingMode}`)}</Field>
        {c.billingMode === 'INVOICE' && (
          <Field label={t('companies.fields.paymentTermsDays')}>{t('companies.days', { count: c.paymentTermsDays })}</Field>
        )}
        <Field label={t('companies.fields.discount')}>{formatDiscount(c.discountBps)}</Field>
        <Field label={t('companies.fields.currency')}>{c.currency}</Field>
        {c.notes && <Field label={t('companies.fields.notes')}><span className="whitespace-pre-wrap">{c.notes}</span></Field>}
      </dl>
    </Card>
  );
}

function ContactCard({ company: c }: { company: CompanyDto }) {
  const { t } = useTranslation();
  return (
    <Card title={t('companies.contact')}>
      <dl>
        <Field label={t('companies.fields.contactName')}>{c.contactName ?? '—'}</Field>
        <Field label={t('companies.fields.contactPhone')}>
          {c.contactPhone ? (
            <a href={`tel:${c.contactPhone.replace(/[^+0-9]/g, '')}`} className="tabular-nums underline-offset-2 hover:underline">{c.contactPhone}</a>
          ) : (
            '—'
          )}
        </Field>
        <Field label={t('companies.fields.billingEmail')}>
          <a href={`mailto:${mailtoAddress(c.billingEmail)}`} className="underline-offset-2 hover:underline">{c.billingEmail}</a>
        </Field>
        <Field label={t('companies.fields.billingAddress')}>{c.billingAddress ?? '—'}</Field>
        <Field label={t('companies.fields.vatNumber')}>{c.vatNumber ?? '—'}</Field>
        <Field label={t('companies.since')}>{formatDate(c.createdAt)}</Field>
      </dl>
    </Card>
  );
}

function RidesCard({ companyId, companyName }: { companyId: string; companyName: string }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const rides = useCompanyRides(companyId, page);
  const canSeeAll = useCan('bookings.read');

  return (
    <Card
      title={t('companies.rides')}
      actions={
        canSeeAll ? (
          <Link to="/bookings" search={{ q: companyName }} className="text-sm underline-offset-2 hover:underline">
            {t('companies.allRides')}
          </Link>
        ) : undefined
      }
    >
      {rides.isPending ? (
        <SkeletonRows rows={4} />
      ) : rides.isError ? (
        <ErrorState error={rides.error} onRetry={() => void rides.refetch()} />
      ) : rides.data.items.length === 0 ? (
        <EmptyState message={t('companies.noRides')} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t('bookings.col.pickup')}</th>
                  <th className="py-2 pr-4 font-medium">{t('bookings.col.reference')}</th>
                  <th className="py-2 pr-4 font-medium">{t('bookings.col.class')}</th>
                  <th className="py-2 pr-4 font-medium">{t('bookings.col.customer')}</th>
                  <th className="py-2 pr-4 text-right font-medium">{t('bookings.col.price')}</th>
                  <th className="py-2 font-medium">{t('bookings.col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {rides.data.items.map((b) => (
                  <tr key={b.id} className="border-b border-border last:border-0">
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <div className="tabular-nums font-medium">{formatTime(b.pickupAt)}</div>
                      <div className="text-xs text-text-muted">{formatDate(b.pickupAt)}</div>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <Link to="/bookings/$bookingId" params={{ bookingId: b.id }} className="font-medium underline-offset-2 hover:underline">
                        {b.reference}
                      </Link>
                      {b.orderReference && <div className="text-xs text-text-muted">{b.orderReference}</div>}
                    </td>
                    <td className="py-2.5 pr-4">{b.categoryName}</td>
                    <td className="py-2.5 pr-4">{b.customerName}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums whitespace-nowrap">
                      {formatMoney(b.priceMinor, b.currency)}
                      {b.onAccount && <div className="text-xs text-text-muted">{t('companies.onAccount')}</div>}
                    </td>
                    <td className="py-2.5"><StatusBadge status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={rides.data.page} pageSize={rides.data.pageSize} total={rides.data.total} onPage={setPage} />
        </>
      )}
    </Card>
  );
}

function RequestsCard({ companyId }: { companyId: string }) {
  const { t } = useTranslation();
  const canRead = useCan('enquiries.read');
  const requests = useCompanyRequests(companyId, canRead);
  if (!canRead) return null;

  return (
    <Card title={t('companies.requests')}>
      {requests.isPending ? (
        <SkeletonRows rows={3} />
      ) : requests.isError ? (
        <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
      ) : requests.data.items.length === 0 ? (
        <EmptyState message={t('companies.noRequests')} />
      ) : (
        <ul className="divide-y divide-border">
          {requests.data.items.map((e) => (
            <li key={e.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <Link to="/enquiries" search={{ tab: 'all', q: e.email }} className="font-medium underline-offset-2 hover:underline">
                  {e.name}
                </Link>
                <span className="ml-2 text-xs text-text-muted tabular-nums">{formatDateTime(e.createdAt)}</span>
                <p className="truncate text-text-muted" title={e.message}>{e.message}</p>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-xs ${e.status === 'NEW' ? 'border-warning/40 bg-warning-bg' : 'border-border bg-canvas text-text-muted'}`}
              >
                {t(`companies.requestStatus.${e.status}`)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
