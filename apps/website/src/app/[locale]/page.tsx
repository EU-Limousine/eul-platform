import { setRequestLocale } from 'next-intl/server';
import { HomeRedesign } from '@/components/home/redesign/home-redesign';
import { SiteJsonLd } from '@/components/seo/json-ld';
import { fetchPublicCategories } from '@/lib/public-api';

// Fleet prices refresh every 5 minutes (incremental static regeneration).
export const revalidate = 300;

/** Home page (redesign). The earlier options 1 and 2 stay viewable at /[locale]/preview/[variant]. */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const categories = await fetchPublicCategories(locale);

  return (
    <main>
      <SiteJsonLd locale={locale} />
      <HomeRedesign categories={categories} />
    </main>
  );
}
