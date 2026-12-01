import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { ScrollDrawPath } from '@/components/motion/scroll-draw';
import { SplitTitle } from '@/components/motion/split-title';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';

const PATH = 'M-20 100 C 360 100, 520 30, 860 40 S 1300 90, 1460 60';

/** Closing call to action with the route line running underneath. */
export function RouteCta() {
  const t = useTranslations('home.redesign.cta');
  const c = useTranslations('pages.common.cta');
  return (
    <section data-draw-box className="relative overflow-hidden bg-site-dark text-site-on-dark">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] w-full overflow-visible">
        <path className="route-path-ghost" d={PATH} />
        <ScrollDrawPath d={PATH} className="route-path" />
      </svg>
      <Container className="relative grid items-end gap-10 py-24 lg:grid-cols-[7fr_5fr] lg:py-32">
        <Reveal>
          <SplitTitle text={t('title')} className="max-w-[12em] font-display text-4xl leading-[1.05] sm:text-6xl" />
        </Reveal>
        <Reveal>
          <p className="rv mb-6 text-site-on-dark-muted">{t('text')}</p>
          <div className="rv flex flex-wrap gap-3 lg:justify-end">
            <Link href="/book" className="btn btn-gold">
              {c('book')} <ArrowRight size={16} aria-hidden className="btn-ico" />
            </Link>
            <Link href="/contact" className="btn btn-ghost-dark">
              {c('contact')}
            </Link>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
