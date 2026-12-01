import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { SITE_URL } from '@/lib/page-metadata';

/**
 * robots.txt: everything is crawlable except the booking flow (every language), design previews
 * and the API. Paths are listed per language because not every crawler understands wildcards.
 */
export default function robots(): MetadataRoute.Robots {
  const perLocale = routing.locales.flatMap((l) => [`/${l}/book`, `/${l}/preview`]);
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: [...perLocale, '/api/'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
