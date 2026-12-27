import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PortalSetPasswordForm } from '@/features/portal/set-password-form';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'portal' });
  // Personal pages: never in search results.
  return { title: `${t('setPassword.metaTitle')} | EU Limousine`, robots: { index: false, follow: false } };
}

export default async function PortalSetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="min-h-[70vh] bg-site-surface">
      <PortalSetPasswordForm />
    </main>
  );
}
