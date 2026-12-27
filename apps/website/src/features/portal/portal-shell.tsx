'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { PortalMeDto } from '@eul/api-client';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { logout, restore } from './portal-api';

const MeContext = createContext<PortalMeDto | null>(null);

/** The signed-in person, inside <PortalShell>. */
export function usePortalMe(): PortalMeDto {
  const me = useContext(MeContext);
  if (!me) throw new Error('usePortalMe() outside <PortalShell>');
  return me;
}

const NAV = [
  { href: '/portal', key: 'overview', adminOnly: false },
  { href: '/portal/book', key: 'book', adminOnly: false },
  { href: '/portal/rides', key: 'rides', adminOnly: false },
  { href: '/portal/users', key: 'users', adminOnly: true },
] as const;

/**
 * Every signed-in portal page: restores the session (or sends to sign-in), shows the company,
 * the menu and "Sign out", and gives the page the signed-in person.
 */
export function PortalShell({ children }: { children: ReactNode }) {
  const t = useTranslations('portal');
  const router = useRouter();
  const pathname = usePathname();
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

  if (!me) return <p role="status" className="mx-auto max-w-5xl px-5 py-20 text-text-muted">{t('home.loading')}</p>;

  return (
    <MeContext.Provider value={me}>
      <div className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="text-xs font-medium text-site-gold-text">{t('eyebrow')}</p>
            <p className="font-display text-lg text-text">{me.company.name}</p>
          </div>
          <nav aria-label={t('nav.label')}>
            <ul className="flex flex-wrap items-center gap-1 text-sm">
              {NAV.filter((item) => !item.adminOnly || me.role === 'CORPORATE_ADMIN').map((item) => {
                const active = item.href === '/portal' ? pathname === '/portal' : pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`rounded-control px-3 py-2 ${active ? 'bg-site-dark text-on-dark' : 'text-text hover:bg-site-surface'}`}
                    >
                      {t(`nav.${item.key}`)}
                    </Link>
                  </li>
                );
              })}
              <li>
                <button type="button" onClick={() => void signOut()} className="rounded-control px-3 py-2 text-text-muted hover:text-text">
                  {t('home.signOut')}
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </div>
      <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:py-14">{children}</div>
    </MeContext.Provider>
  );
}
