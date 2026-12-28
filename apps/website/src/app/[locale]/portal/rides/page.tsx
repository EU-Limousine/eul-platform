import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PortalRides } from '@/features/portal/portal-rides';
import { PortalShell } from '@/features/portal/portal-shell';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'portal' });
  // Personal pages: never in search results.
  return { title: `${t('rides.metaTitle')} | EU Limousine`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="min-h-[70vh] bg-site-surface">
      <PortalShell>
        <PortalRides />
      </PortalShell>
    </main>
  );
}
