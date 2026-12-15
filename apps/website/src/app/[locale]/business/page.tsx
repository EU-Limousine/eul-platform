import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CheckList, CtaBand, FaqJsonLd, FaqList, PageHero, PointList, Section, type Faq } from '@/components/page/blocks';
import { CircleCheck } from 'lucide-react';
import { EnquiryForm } from '@/components/page/enquiry-form';
import { HotelsSection } from '@/components/page/hotels-section';
import { Link } from '@/i18n/navigation';
import { pageMetadata } from '@/lib/page-metadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.business' });
  return pageMetadata({ locale, path: '/business', title: t('metaTitle'), description: t('text'), image: '/images/site/hero-business.jpg' });
}

/**
 * Business travel. Only what works today is promised (booking for guests, notes for the chauffeur,
 * email confirmations). Business accounts with invoicing are Phase 2C → described as "on request".
 */
export default async function BusinessPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.business');
  const common = await getTranslations('pages.common');
  const faqs = t.raw('faq') as Faq[];

  return (
    <main>
      <PageHero
        eyebrow={t('eyebrow')}
        title={t('title')}
        text={t('text')}
        image="/images/site/hero-business.jpg"
        imagePosition="70% center"
        crumbs={[{ href: '/', label: common('home') }, { label: t('eyebrow') }]}
        footer={
          <ul className="grid gap-4 text-sm sm:grid-cols-3">
            {(t.raw('heroPoints') as string[]).map((point) => (
              <li key={point} className="flex items-center gap-3">
                <CircleCheck size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-site-gold" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        }
      >
        <a href="#enquiry" className="btn btn-gold">
          {t('cta')}
        </a>
        <Link href="/book" className="btn btn-ghost-dark">
          {t('bookCta')}
        </Link>
      </PageHero>

      <Section title={t('benefitsTitle')} intro={t('benefitsIntro')}>
        <CheckList items={t.raw('benefits') as string[]} />
      </Section>

      <Section title={t('useCasesTitle')} tone="dark">
        <PointList items={t.raw('useCases') as { title: string; text: string }[]} tone="dark" />
      </Section>

      <HotelsSection />

      <Section id="enquiry" title={t('formTitle')} intro={t('formText')}>
        <div className="max-w-3xl">
          <EnquiryForm type="BUSINESS" topic="business" />
        </div>
      </Section>

      <Section title={common('faqTitle')} tone="white">
        <div className="max-w-3xl">
          <FaqList items={faqs} />
        </div>
        <FaqJsonLd items={faqs} />
      </Section>
      <CtaBand />
    </main>
  );
}
