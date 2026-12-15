import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Luggage, Users } from 'lucide-react';
import { fleetImage } from '@/components/home/content';
import { SplitTitle } from '@/components/motion/split-title';
import { CtaBand, PageHero, PhotoRow, Section } from '@/components/page/blocks';
import { GoldLink } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/page-metadata';
import { fetchPublicCategories } from '@/lib/public-api';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.fleet' });
  return pageMetadata({ locale, path: '/fleet', title: t('metaTitle'), description: t('text'), image: '/images/site/fleet-first.jpg' });
}

/** Every active vehicle class, live from the dashboard (never hard-coded), as alternating photo rows. */
export default async function FleetPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.fleet');
  const common = await getTranslations('pages.common');
  const f = await getTranslations('home.fleet');
  const r = await getTranslations('home.redesign.fleet');
  const categories = await fetchPublicCategories(locale);

  return (
    <main>
      <PageHero title={t('title')} text={t('text')} image="/images/site/hero-fleet.jpg" imagePosition="65% center" crumbs={[{ href: '/', label: common('home') }, { label: t('eyebrow') }]}>
        <GoldLink href="/book">{common('getPrice')}</GoldLink>
      </PageHero>

      <Section>
        {categories.length > 0 ? (
          categories.map((c, i) => {
            const quote = c.code === 'LUXURY_COACH';
            return (
              <PhotoRow key={c.id} image={fleetImage(c.code)} flip={i % 2 === 1}>
                <SplitTitle text={c.name} className="font-display text-4xl leading-tight text-text sm:text-5xl" />
                {c.exampleModel && <p className="rv mt-2 text-text-muted">{f('orSimilar', { model: c.exampleModel })}</p>}
                <dl className="rv mt-6 grid grid-cols-2 border-t border-border text-sm">
                  <div className="py-4">
                    <dt className="flex items-center gap-1.5 text-text-muted"><Users size={14} aria-hidden /> {f('seatsLabel')}</dt>
                    <dd className="mt-1 text-base font-semibold tabular-nums">{f('seats', { count: c.maxPassengers })}</dd>
                  </div>
                  {c.luggageNote && (
                    <div className="border-l border-border py-4 pl-4">
                      <dt className="flex items-center gap-1.5 text-text-muted"><Luggage size={14} aria-hidden /> {f('luggageLabel')}</dt>
                      <dd className="mt-1 text-base font-semibold">{c.luggageNote}</dd>
                    </div>
                  )}
                </dl>
                <div className="rv mt-7">
                  <Link href={quote ? '/contact' : '/book'} className="btn btn-dark">
                    {quote ? r('quote') : r('book')}
                  </Link>
                </div>
              </PhotoRow>
            );
          })
        ) : (
          <p className="text-text-muted">{t('empty')}</p>
        )}
        <p className="mt-10 max-w-3xl text-sm text-text-muted">{common('vehicleNote')}</p>
      </Section>
      <CtaBand />
    </main>
  );
}
