import type { CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import SitePhoto from '@/components/site-photo';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import { Container } from '../../ui';
import { HIGHLIGHTS } from '../content';
import { Highlights } from '../heroes';
import { QuickBooking } from '../quick-booking';

/** Background photo; see docs/website-images.md. Missing file → plain dark hero. */
const HERO_PHOTO = '/images/site/hero-home.jpg';

const ROUTE = 'M52 262 C 150 262, 170 150, 250 140 S 352 92, 372 58';

/** Hero: Copenhagen photo behind the headline, the route from CPH to "your address in Denmark" drawing itself, and the booking bar. */
export function HeroRoute() {
  const t = useTranslations('home.hero.classic');
  const r = useTranslations('home.redesign.heroRoute');
  return (
    <section className="bg-site-surface">
      <div className="hero-glow relative overflow-hidden bg-site-dark pt-16 pb-40 text-site-on-dark sm:pt-24 lg:pb-44">
        <SitePhoto src={HERO_PHOTO} alt="" fill priority sizes="100vw" className="object-cover object-[70%_center]" />
        {/* Keeps the headline and route readable: solid on the left, photo shows through on the right. */}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-site-dark via-site-dark/85 to-site-dark/55" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-site-dark to-transparent" />
        <Container className="relative grid items-end gap-12 lg:grid-cols-[7fr_5fr]">
          <Reveal>
            <SplitTitle as="h1" text={t('title')} className="max-w-[11.5em] font-display text-[2.75rem] leading-[1.03] sm:text-6xl lg:text-[5.25rem]" />
            <p className="rv mt-7 max-w-xl text-lg leading-relaxed text-site-on-dark-muted" style={{ '--d': '500ms' } as CSSProperties}>
              {t('text')}
            </p>
            <div className="rv" style={{ '--d': '700ms' } as CSSProperties}>
              <Highlights keys={HIGHLIGHTS.classic} />
            </div>
          </Reveal>
          <svg viewBox="0 0 420 320" role="img" aria-label={r('label')} className="route-draw-on-load w-full max-w-[400px] justify-self-start overflow-visible lg:justify-self-end">
            <path className="route-path-ghost" d={ROUTE} />
            <path className="route-path" pathLength={1} d={ROUTE} />
            <circle className="route-pick" cx="52" cy="262" r="9" />
            <circle className="route-drop" cx="372" cy="58" r="9" />
            <text className="route-label" x="52" y="298">
              <tspan className="route-label-em">{r('from')}</tspan> {r('fromNote')}
            </text>
            <text className="route-label route-label-end" x="372" y="32" textAnchor="end">
              <tspan className="route-label-em">{r('to')}</tspan> {r('toNote')}
            </text>
          </svg>
        </Container>
      </div>
      <Container className="relative z-10 -mt-24 pb-6">
        <Reveal>
          <div className="rv" style={{ '--d': '900ms' } as CSSProperties}>
            <QuickBooking variant="bar" />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
