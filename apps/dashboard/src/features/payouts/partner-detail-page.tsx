import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Can, useCan } from '@/features/auth/can';
import { formatPercent } from '@/shared/lib/percent';
import { Card, Field } from '@/shared/ui/card';
import { SecondaryButton } from '@/shared/ui/form';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { usePartner, usePartnerDrivers, usePartnerVehicles } from './api';
import { EarningsCard } from './earnings-card';
import { PartnerFormDialog } from './partner-form-dialog';
import { StatementsCard } from './statements-card';

/** One partner company: terms, its drivers and cars, earnings per period and payout statements. */
export function PartnerDetailPage({ partnerId }: { partnerId: string }) {
  const { t } = useTranslation();
  const partner = usePartner(partnerId);
  const drivers = usePartnerDrivers(partnerId);
  const vehicles = usePartnerVehicles(partnerId);
  const canPayouts = useCan('payouts.read');
  const [editOpen, setEditOpen] = useState(false);

  return (
    <section className="space-y-5">
      <Link to="/partners" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
        <ArrowLeft size={16} aria-hidden /> {t('partners.backToList')}
      </Link>
      {partner.isPending ? (
        <SkeletonRows rows={8} />
      ) : partner.isError ? (
        <ErrorState error={partner.error} onRetry={() => void partner.refetch()} />
      ) : (
        <>
          <header className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-display text-2xl font-semibold text-text">{partner.data.name}</h1>
            <Can permission="partners.write">
              <SecondaryButton onClick={() => setEditOpen(true)}>
                <Pencil size={16} aria-hidden /> {t('partners.edit')}
              </SecondaryButton>
            </Can>
          </header>

          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              {canPayouts && <EarningsCard source={{ partnerId }} showDriver />}
              {canPayouts && <StatementsCard filter={{ partnerId }} />}
              <Card title={t('partners.driversTitle')}>
                {drivers.isPending ? (
                  <SkeletonRows rows={3} />
                ) : !drivers.data || drivers.data.items.length === 0 ? (
                  <EmptyState message={t('partners.noDrivers')} />
                ) : (
                  <ul className="divide-y divide-border text-sm">
                    {drivers.data.items.map((d) => (
                      <li key={d.id} className="flex items-center justify-between py-2">
                        <Link to="/drivers/$driverId" params={{ driverId: d.id }} className="font-medium underline-offset-2 hover:underline">
                          {d.name}
                        </Link>
                        <span className="text-xs text-text-muted">{d.vehicle ? `${d.vehicle.plate} · ${d.vehicle.categoryName}` : '—'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
            <div className="space-y-5">
              <Card title={t('partners.terms')}>
                <dl>
                  <Field label={t('partners.fields.commission')}>{formatPercent(partner.data.commissionBps)}</Field>
                  <Field label={t('partners.fields.settlementPeriod')}>{t(`payouts.periods.${partner.data.settlementPeriod}`)}</Field>
                  <Field label={t('partners.fields.bankAccount')}>{partner.data.bankAccount ?? '—'}</Field>
                  <Field label={t('partners.fields.cvr')}>{partner.data.cvr ?? '—'}</Field>
                  <Field label={t('partners.fields.contactName')}>{partner.data.contactName ?? '—'}</Field>
                  <Field label={t('partners.fields.email')}>{partner.data.email}</Field>
                  <Field label={t('partners.fields.phone')}>{partner.data.phone ?? '—'}</Field>
                  <Field label={t('partners.fields.address')}>{partner.data.address ?? '—'}</Field>
                  <Field label={t('partners.fields.notes')}>{partner.data.notes ?? '—'}</Field>
                </dl>
              </Card>
              <Card title={t('partners.vehiclesTitle')}>
                {vehicles.isPending ? (
                  <SkeletonRows rows={3} />
                ) : !vehicles.data || vehicles.data.items.length === 0 ? (
                  <EmptyState message={t('partners.noVehicles')} />
                ) : (
                  <ul className="divide-y divide-border text-sm">
                    {vehicles.data.items.map((v) => (
                      <li key={v.id} className="py-2">
                        <div className="font-medium">{v.make} {v.model}</div>
                        <div className="text-xs text-text-muted">{v.plate} · {v.categoryName}{v.isActive ? '' : ` · ${t('common.inactive')}`}</div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-text-muted">{t('partners.linkHint')}</p>
              </Card>
            </div>
          </div>

          <PartnerFormDialog open={editOpen} onOpenChange={setEditOpen} partner={partner.data} />
        </>
      )}
    </section>
  );
}
