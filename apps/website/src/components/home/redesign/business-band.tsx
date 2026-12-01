import type { CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';

/** Business travel band: what companies get today (from pages.business), link to the Business page. */
export function BusinessBand() {
  const t = useTranslations('home.redesign.business');
  const b = useTranslations('pages.business');
  const benefits = (b.raw('benefits') as string[]).slice(0, 4);
  return (
    <section className="bg-site-dark-2 py-24 text-site-on-dark lg:py-32">
      <Container className="grid items-start gap-12 lg:grid-cols-[5fr_7fr] lg:gap-24">
        <Reveal>
          <SplitTitle text={t('title')} className="font-display text-4xl leading-[1.08] sm:text-5xl" />
          <p className="rv mt-5 mb-8 text-site-on-dark-muted">{t('text')}</p>
          <div className="rv">
            <Link href="/business" className="btn btn-gold">
              {t('cta')} <ArrowRight size={16} aria-hidden className="btn-ico" />
            </Link>
          </div>
        </Reveal>
        <Reveal as="ul" className="grid border-t border-site-line-dark sm:grid-cols-2">
          {benefits.map((text, i) => (
            <li
              key={text}
              className={`rv border-b border-site-line-dark py-6 pr-6 ${i % 2 === 1 ? 'sm:border-l sm:pl-6' : ''}`}
              style={{ '--d': `${i * 100}ms` } as CSSProperties}
            >
              <span aria-hidden className="mb-3 block h-px w-8 bg-site-gold" />
              <p className="text-site-on-dark">{text}</p>
            </li>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}
