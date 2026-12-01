import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { ScrollDrawPath } from '@/components/motion/scroll-draw';
import { SplitTitle } from '@/components/motion/split-title';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';

const PATH = 'M210 200 C 260 220, 290 290, 318 318';

/** Where we drive today: an abstract map of Copenhagen and CPH with the route between them. */
export function AreaMap({ showLink = true }: { showLink?: boolean }) {
  const t = useTranslations('home.redesign.area');
  const a = useTranslations('pages.areas');
  return (
    <section className="bg-site-surface py-24 lg:py-32">
      <Container className="grid items-center gap-12 lg:grid-cols-[7fr_5fr] lg:gap-20">
        <Reveal>
          <div data-draw-box role="img" aria-label={t('mapLabel')} className="rv-clip relative aspect-[4/3] overflow-hidden rounded-card bg-site-dark">
            <svg viewBox="0 0 600 450" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
              <path className="map-coast" d="M0 0 H360 C 380 70, 330 120, 352 180 C 372 240, 420 250, 430 310 C 440 370, 400 410, 420 450 H0 Z" />
              <path className="route-path-ghost" d={PATH} />
              <ScrollDrawPath d={PATH} className="route-path" />
              <circle className="map-pulse" cx="210" cy="200" r="10" />
              <circle className="route-drop" cx="210" cy="200" r="7" />
              <circle className="route-pick" cx="318" cy="318" r="7" />
              <text className="route-label" x="196" y="182" textAnchor="end"><tspan className="route-label-em">{t('city')}</tspan></text>
              <text className="route-label" x="318" y="352" textAnchor="middle"><tspan className="route-label-em">CPH</tspan> {t('airport')}</text>
            </svg>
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
