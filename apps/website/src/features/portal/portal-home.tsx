'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PortalMeDto } from '@eul/api-client';
import { COMPANY } from '@/config/site';
import { useRouter } from '@/i18n/navigation';
import { logout, restore } from './portal-api';

/**
 * The portal after sign-in. Slice 4: who is signed in and for which company.
 * Booking, rides, invoices and users arrive here in slice 5.
 */
export function PortalHome() {
  const t = useTranslations('portal');
  const router = useRouter();
  const [me, setMe] = useState<PortalMeDto | null>(null);

  useEffect(() => {
    void restore().then((user) => {
      if (user) setMe(user);
      else router.replace('/portal/login');
    });
  }, [router]);

  async function signOut() {
    await logout().catch(() => undefined);
    router.replace('/portal/login');
  }

  if (!me) {
    return <p role="status" className="mx-auto max-w-3xl px-5 py-20 text-text-muted">{t('home.loading')}</p>;
  }

  const discount = me.company.discountBps
    ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(me.company.discountBps / 100)} %`
    : null;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-14 sm:py-20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-site-gold-text">{t('eyebrow')} · {me.company.name}</p>
          <h1 className="mt-2 font-display text-3xl text-text sm:text-4xl">{t('home.title', { name: me.name })}</h1>
        </div>
        <button type="button" onClick={() => void signOut()} className="rounded-control border border-border px-4 py-2 text-sm text-text hover:bg-site-surface">
          {t('home.signOut')}
        </button>
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-[3fr_2fr]">
        <section className="rounded-card bg-site-dark p-7 text-site-on-dark">
          <h2 className="font-display text-2xl">{t('home.soonTitle')}</h2>
          <p className="mt-2 text-site-on-dark-muted">{t('home.soonText')}</p>
          <ul className="mt-5 space-y-2">
            {COMPANY.phone && (
              <li><a href={`tel:${COMPANY.phone.replace(/\s/g, '')}`} className="text-site-gold underline-offset-4 hover:underline">{t('home.call', { phone: COMPANY.phone })}</a></li>
            )}
            {COMPANY.email && (
              <li><a href={`mailto:${COMPANY.email}`} className="text-site-gold underline-offset-4 hover:underline">{t('home.email', { email: COMPANY.email })}</a></li>
            )}
          </ul>
        </section>

        <section className="rounded-card border border-border bg-surface p-7">
          <h2 className="font-display text-xl text-text">{t('home.account')}</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-text-muted">{t('home.company')}</dt><dd className="text-text">{me.company.name}</dd></div>
            <div><dt className="text-text-muted">{t('home.signedInAs')}</dt><dd className="text-text">{me.name} · {me.email}</dd></div>
            <div><dt className="text-text-muted">{t('home.role')}</dt><dd className="text-text">{t(`home.roles.${me.role}`)}</dd></div>
            <div><dt className="text-text-muted">{t('home.payment')}</dt><dd className="text-text">{t(`home.billing.${me.company.billingMode}`)}</dd></div>
            {discount && <div><dt className="text-text-muted">{t('home.discount')}</dt><dd className="text-text tabular-nums">{discount}</dd></div>}
          </dl>
        </section>
      </div>
    </div>
  );
}
