import type { Metadata, Viewport } from 'next';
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
import { ContactDock } from '@/features/chat/contact-dock';
import { SiteHeader } from '@/components/site-header';
import { HOME_VARIANT } from '@/config/site';
import { ConsentProvider } from '@/features/consent/consent-provider';
import { routing } from '@/i18n/routing';
import { DEFAULT_SHARE_IMAGE, IS_PUBLIC_SITE, SITE_URL } from '@/lib/page-metadata';
import '../globals.css';

// Self-hosted at build time by next/font. Only the weights we use.
const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-inter', display: 'swap' });
const playfair = Playfair_Display({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-playfair', display: 'swap' });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Browser bar colour on phones (matches the dark header). */
export const viewport: Viewport = { themeColor: '#0b1622', colorScheme: 'dark light' };

/**
 * Site-wide SEO defaults; every page adds its own title, description, canonical and share image
 * (lib/page-metadata.ts). Favicon and app icons come from src/app/favicon.ico, icon.svg and
 * apple-icon.png (Next.js file conventions); manifest icons from public/icons.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  // hreflang for every language + x-default (English)
  const languages = Object.fromEntries(routing.locales.map((l) => [l, `${SITE_URL}/${l}`]));
  const verification = process.env.GOOGLE_SITE_VERIFICATION;
  return {
    metadataBase: new URL(SITE_URL),
    title: t('title'),
    description: t('description'),
    applicationName: 'EU Limousine',
    alternates: { canonical: `/${locale}`, languages: { ...languages, 'x-default': `${SITE_URL}/en` } },
    openGraph: {
      type: 'website',
      siteName: 'EU Limousine',
      locale,
      url: `${SITE_URL}/${locale}`,
      title: t('title'),
      description: t('description'),
      images: [{ url: DEFAULT_SHARE_IMAGE, width: 1200, height: 630, alt: 'EU Limousine' }],
    },
    twitter: { card: 'summary_large_image', title: t('title'), description: t('description'), images: [DEFAULT_SHARE_IMAGE] },
    // Staging and previews also send X-Robots-Tag: noindex (next.config.ts).
    robots: IS_PUBLIC_SITE
      ? { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } }
      : { index: false, follow: false },
    formatDetection: { telephone: false, email: false, address: false },
    // Google Search Console: set GOOGLE_SITE_VERIFICATION on the website service (not a secret).
    ...(verification ? { verification: { google: verification } } : {}),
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
            <ContactDock />
          </ConsentProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
