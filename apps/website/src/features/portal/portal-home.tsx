'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PortalRideDto } from '@eul/api-client';
import { COMPANY } from '@/config/site';
import { Link } from '@/i18n/navigation';
import { listRides } from './portal-api';
import { usePortalMe } from './portal-shell';
import { RideList } from './ride-list';

/** Portal start page: welcome, the next rides, "Book rides", and the account's terms. */
export function PortalHome() {
  const t = useTranslations('portal');
  const me = usePortalMe();
  const [next, setNext] = useState<PortalRideDto[] | null>(null);

  useEffect(() => {
    listRides('upcoming', 1, 5)
      .then((d) => setNext(d.items))
      .catch(() => setNext([]));
  }, []);

  const discount = me.company.discountBps
    ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(me.company.discountBps / 100)} %`
    : null;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl text-text sm:text-4xl">{t('home.title', { name: me.name })}</h1>
        <Link href="/portal/book" className="rounded-control bg-site-dark px-5 py-3 text-sm font-medium text-on-dark">{t('overview.book')}</Link>
      </div>

      <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-xl text-text">{t('overview.next')}</h2>
            <Link href="/portal/rides" className="text-sm text-text-muted underline-offset-4 hover:text-text hover:underline">{t('overview.allRides')}</Link>
          </div>
          {next === null ? (
            <p role="status" className="text-text-muted">{t('rides.loading')}</p>
          ) : next.length === 0 ? (
            <p className="rounded-card border border-border bg-surface px-5 py-8 text-text-muted">{t('rides.noneUpcoming')}</p>
          ) : (
            <RideList rides={next} showBooker={me.role === 'CORPORATE_ADMIN'} />
          )}
        </section>

        <div className="space-y-6">
          <section className="rounded-card border border-border bg-surface p-6">
            <h2 className="font-display text-xl text-text">{t('home.account')}</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="text-text-muted">{t('home.company')}</dt><dd className="text-text">{me.company.name}</dd></div>
              <div><dt className="text-text-muted">{t('home.signedInAs')}</dt><dd className="text-text">{me.name} · {me.email}</dd></div>
              <div><dt className="text-text-muted">{t('home.role')}</dt><dd className="text-text">{t(`home.roles.${me.role}`)}</dd></div>
              <div><dt className="text-text-muted">{t('home.payment')}</dt><dd className="text-text">{t('overview.onAccount')}</dd></div>
              {discount && <div><dt className="text-text-muted">{t('home.discount')}</dt><dd className="text-text tabular-nums">{discount}</dd></div>}
            </dl>
          </section>
          <section className="rounded-card bg-site-dark p-6 text-site-on-dark">
            <h2 className="font-display text-xl">{t('overview.helpTitle')}</h2>
            <p className="mt-2 text-sm text-site-on-dark-muted">{t('overview.helpText')}</p>
            <ul className="mt-4 space-y-1.5 text-sm">
              {COMPANY.phone && <li><a href={`tel:${COMPANY.phone.replace(/\s/g, '')}`} className="text-site-gold underline-offset-4 hover:underline">{t('home.call', { phone: COMPANY.phone })}</a></li>}
              {COMPANY.email && <li><a href={`mailto:${COMPANY.email}`} className="text-site-gold underline-offset-4 hover:underline">{t('home.email', { email: COMPANY.email })}</a></li>}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
