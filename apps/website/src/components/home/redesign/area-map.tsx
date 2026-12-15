import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';
import { CopenhagenMap } from './copenhagen-map';

/** Where we drive today: a map of Copenhagen, Amager and CPH with the route between them. */
export function AreaMap({ showLink = true }: { showLink?: boolean }) {
  const t = useTranslations('home.redesign.area');
  const a = useTranslations('pages.areas');
  return (
    <section className="bg-site-surface py-24 lg:py-32">
      <Container className="grid items-center gap-12 lg:grid-cols-[7fr_5fr] lg:gap-20">
        <Reveal>
          <div data-draw-box role="img" aria-label={t('mapLabel')} className="rv-clip relative aspect-[4/3] overflow-hidden rounded-card bg-site-dark">
            <CopenhagenMap city={t('city')} airport={t('airport')} sweden={t('sweden')} />
          </div>
        </Reveal>
        <Reveal>
          <SplitTitle text={t('title')} className="font-display text-4xl leading-[1.08] text-text sm:text-5xl" />
          <p className="rv mt-5 text-lg leading-relaxed text-text-muted">{t('text')}</p>
          <p className="rv mt-4 text-text">{a('more')}</p>
          {showLink && (
            <div className="rv mt-7">
              <Link href="/service-areas" className="link-line font-semibold text-text">
                {t('link')} <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
          )}
        </Reveal>
      </Container>
    </section>
  );
}
