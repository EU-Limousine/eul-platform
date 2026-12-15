import type { Metadata } from 'next';
import { routing } from '@/i18n/routing';

export const SITE_URL = (process.env.SITE_URL ?? 'https://eulimousine.com').replace(/\/$/, '');

/** False on staging and previews: search engines must not index them (audit W4). */
export const IS_PUBLIC_SITE = SITE_URL === 'https://eulimousine.com';

/** `/en` + path, e.g. path '/fleet' → '/en/fleet'; path '' → '/en'. */
/** Shown when a link is shared and the page has no photo of its own (1200 × 630). */
export const DEFAULT_SHARE_IMAGE = '/images/site/og-default.jpg';

export const localePath = (locale: string, path: string) => `/${locale}${path}`;

/**
 * Per-page title, description, canonical URL and hreflang links (all 7 languages + x-default → English).
 * Every page sets its own canonical; the layout's canonical is only the home page's.
 */
export function pageMetadata({
  locale,
  path,
  title,
  description,
  noindex = false,
  image,
}: {
  locale: string;
  path: string;
  title: string;
  description?: string;
  noindex?: boolean;
  image?: string;
}): Metadata {
  const languages = Object.fromEntries(routing.locales.map((l) => [l, `${SITE_URL}${localePath(l, path)}`]));
  const shareImage = image ?? DEFAULT_SHARE_IMAGE;
  return {
    title,
    description,
    alternates: { canonical: localePath(locale, path), languages: { ...languages, 'x-default': `${SITE_URL}${localePath('en', path)}` } },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${localePath(locale, path)}`,
      siteName: 'EU Limousine',
      locale,
      type: 'website',
      images: [{ url: shareImage }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [shareImage] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
