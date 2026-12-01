import type { Metadata } from 'next';
import { Inter, Playfair_Display } from 'next/font/google';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LimoSprite } from '@/components/motion/limo';
import { LOADER_HEAD_SCRIPT, PageLoader } from '@/components/motion/page-loader';
import { PageTransition } from '@/components/motion/page-transition';
import { ScrollCar } from '@/components/motion/scroll-car';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { HOME_VARIANT } from '@/config/site';
import { ConsentProvider } from '@/features/consent/consent-provider';
import { routing } from '@/i18n/routing';
import '../globals.css';

// Self-hosted at build time by next/font. Only the weights we use.
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-inter', display: 'swap' });
const playfair = Playfair_Display({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-playfair', display: 'swap' });

const SITE_URL = process.env.SITE_URL ?? 'https://eulimousine.com';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  // hreflang for every language + x-default (English)
  const languages = Object.fromEntries(routing.locales.map((l) => [l, `${SITE_URL}/${l}`]));
  return {
    metadataBase: new URL(SITE_URL),
    title: t('title'),
    description: t('description'),
    alternates: { canonical: `/${locale}`, languages: { ...languages, 'x-default': `${SITE_URL}/en` } },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'meta' });

  return (
    <html lang={locale} className={`${inter.variable} ${playfair.variable} theme-${HOME_VARIANT}`} suppressHydrationWarning>
      <head>
        {/* Adds `is-loading` before the first paint on the first page of a visit (see PageLoader). */}
        <script dangerouslySetInnerHTML={{ __html: LOADER_HEAD_SCRIPT }} />
      </head>
      <body>
        <LimoSprite />
        <PageLoader label={t('loading')} />
        <PageTransition />
        <ScrollCar />
        <NextIntlClientProvider>
          {/* Cookie choices; every optional script must sit inside <ConsentGate>. */}
          <ConsentProvider>
            <SiteHeader />
            {children}
            <SiteFooter />
          </ConsentProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
