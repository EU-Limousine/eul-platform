import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { IS_PUBLIC_SITE, SITE_URL } from '@/lib/page-metadata';

/**
 * robots.txt: everything is crawlable except the booking flow and the business portal (every language), design previews
 * and the API. Paths are listed per language because not every crawler understands wildcards.
 * Staging (any SITE_URL other than the real domain) disallows everything.
 */
export default function robots(): MetadataRoute.Robots {
  const perLocale = routing.locales.flatMap((l) => [`/${l}/book`, `/${l}/preview`, `/${l}/portal`]);
  return {
    rules: IS_PUBLIC_SITE
      ? [{ userAgent: '*', allow: '/', disallow: [...perLocale, '/api/'] }]
      : [{ userAgent: '*', disallow: ['/', ...perLocale, '/api/'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
