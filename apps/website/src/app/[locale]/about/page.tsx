import type { Metadata } from 'next';
import SitePhoto from '@/components/site-photo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CtaBand, PageHero, PointList, Section } from '@/components/page/blocks';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import { Container } from '@/components/ui';
import { COMPANY } from '@/config/site';
import { pageMetadata } from '@/lib/page-metadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.about' });
  return pageMetadata({ locale, path: '/about', title: t('metaTitle'), description: t('text') });
}

/**
 * About. Only facts we have: the promise from the project brief, how booking works, where we drive.
 * Company story, chauffeur standards and company details are TODO(content) and stay hidden until supplied.
 */
export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.about');
  const common = await getTranslations('pages.common');
  const facts = [
    { label: t('facts.name'), value: COMPANY.name },
    { label: t('facts.address'), value: COMPANY.address },
    { label: t('facts.phone'), value: COMPANY.phone },
    { label: t('facts.email'), value: COMPANY.email },
  ].filter((f) => f.value);

  return (
    <main>
      <PageHero title={t('title')} text={t('text')} image="/images/site/hero-about.jpg" crumbs={[{ href: '/', label: common('home') }, { label: t('eyebrow') }]} />

      <section className="bg-site-surface pt-16 lg:pt-24">
        <Container>
          <Reveal>
            <div className="rv-clip relative aspect-[21/9] overflow-hidden rounded-sm bg-site-dark">
              <SitePhoto src="/images/site/about-hero.jpg" alt="" fill sizes="100vw" className="object-cover" />
            </div>
          </Reveal>
        </Container>
      </section>

      <section className="bg-site-surface py-20 lg:py-28">
        <Container className="grid items-center gap-12 lg:grid-cols-[5fr_7fr] lg:gap-20">
          <Reveal>
            <div className="rv-clip relative aspect-[4/5] overflow-hidden rounded-sm bg-site-dark">
              <SitePhoto src="/images/site/about-chauffeur.jpg" alt="" fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
            </div>
          </Reveal>
          <Reveal>
            <SplitTitle text={t('promiseTitle')} className="font-display text-4xl leading-[1.08] text-text sm:text-5xl" />
            <p className="rv mt-6 text-lg leading-relaxed text-text-muted">{t('promiseText')}</p>
            <p className="rv mt-4 leading-relaxed text-text-muted">{t('whereText')}</p>
          </Reveal>
        </Container>
      </section>

      <Section title={t('howTitle')} tone="dark">
        <PointList items={t.raw('how') as { title: string; text: string }[]} tone="dark" />
      </Section>

      {facts.length > 1 && (
        <Section title={t('factsTitle')} tone="white">
          <dl className="grid max-w-3xl border-t border-border sm:grid-cols-[200px_1fr]">
            {facts.map((f) => (
              <div key={f.label} className="contents">
                <dt className="border-b border-border py-4 text-sm text-text-muted">{f.label}</dt>
                <dd className="border-b border-border py-4 text-text">{f.value}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
      <CtaBand />
    </main>
  );
}
