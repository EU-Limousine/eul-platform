'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PortalRidePageDto } from '@eul/api-client';
import { Link } from '@/i18n/navigation';
import { errorText } from './messages';
import { listRides } from './portal-api';
import { usePortalMe } from './portal-shell';
import { RideList } from './ride-list';

/** Upcoming and past rides: all of the company's for company admins, their own for bookers. */
export function PortalRides() {
  const t = useTranslations('portal');
  const me = usePortalMe();
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PortalRidePageDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    listRides(when, page)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((err: unknown) => {
        if (alive) setError(errorText(err, t));
      });
    return () => {
      alive = false;
    };
  }, [when, page, t]);

  const admin = me.role === 'CORPORATE_ADMIN';
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-text">{t('rides.title')}</h1>
          <p className="mt-1 text-text-muted">{admin ? t('rides.introAdmin', { company: me.company.name }) : t('rides.introUser')}</p>
        </div>
        <Link href="/portal/book" className="rounded-control bg-site-dark px-4 py-2.5 text-sm font-medium text-on-dark">{t('overview.book')}</Link>
      </div>

      <div role="tablist" aria-label={t('rides.title')} className="inline-flex rounded-control border border-border bg-surface p-1 text-sm">
        {(['upcoming', 'past'] as const).map((w) => (
          <button
            key={w}
            type="button"
            role="tab"
            aria-selected={when === w}
            onClick={() => {
              setWhen(w);
              setPage(1);
            }}
            className={`rounded-control px-4 py-1.5 ${when === w ? 'bg-site-dark text-on-dark' : 'text-text'}`}
          >
            {t(`rides.${w}`)}
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="text-danger">{error}</p>
      ) : !data ? (
        <p role="status" className="text-text-muted">{t('rides.loading')}</p>
      ) : data.items.length === 0 ? (
        <p className="rounded-card border border-border bg-surface px-5 py-8 text-text-muted">{when === 'upcoming' ? t('rides.noneUpcoming') : t('rides.nonePast')}</p>
      ) : (
        <>
          <RideList rides={data.items} showBooker={admin} />
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-control border border-border px-3 py-1.5 disabled:opacity-40">
                {t('rides.previous')}
              </button>
              <span className="text-text-muted tabular-nums">{t('rides.page', { page, pages })}</span>
              <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-control border border-border px-3 py-1.5 disabled:opacity-40">
                {t('rides.next')}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
