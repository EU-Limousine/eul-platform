import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CtaBand, PageHero, PhotoRow, Section } from '@/components/page/blocks';
import { SERVICE_PAGES } from '@/components/page/services-data';
import { SplitTitle } from '@/components/motion/split-title';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/page-metadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.services' });
  return pageMetadata({ locale, path: '/services', title: t('metaTitle'), description: t('metaDescription') });
}

/** Services hub: one editorial row per service page (photo and text alternating), then Business travel. */
export default async function ServicesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.services');
  const common = await getTranslations('pages.common');

  return (
    <main>
      <PageHero title={t('title')} text={t('text')} image="/images/site/hero-services.jpg" imagePosition="75% center" crumbs={[{ href: '/', label: common('home') }, { label: t('eyebrow') }]} />
      <Section>
        {SERVICE_PAGES.map((s, i) => (
          <PhotoRow key={s.slug} image={s.image ?? ''} flip={i % 2 === 1}>
            <SplitTitle text={t(`items.${s.key}.title`)} className="font-display text-4xl leading-tight text-text sm:text-5xl" />
            <p className="rv mt-5 mb-8 text-lg leading-relaxed text-text-muted">{t(`items.${s.key}.short`)}</p>
            <div className="rv flex flex-wrap gap-3">
              <Link href={`/services/${s.slug}`} className="btn btn-dark">
                {common('learnMore')} <ArrowRight size={16} aria-hidden className="btn-ico" />
              </Link>
              {s.booking !== 'enquiry' && (
                <Link href="/book" className="btn btn-ghost-light">
                  {common('getPrice')}
                </Link>
              )}
            </div>
          </PhotoRow>
        ))}
      </Section>
      <Section tone="dark" title={t('business.title')} intro={t('business.text')}>
        <Link href="/business" className="btn btn-gold">
          {common('learnMore')} <ArrowRight size={16} aria-hidden className="btn-ico" />
        </Link>
      </Section>
      <CtaBand />
    </main>
  );
}
