import type { CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { ScrollDrawPath } from '@/components/motion/scroll-draw';
import { SplitTitle } from '@/components/motion/split-title';
import { Container } from '../../ui';
import { STEP_KEYS } from '../content';

/** How it works: the four booking steps on the route line, which draws itself while scrolling. */
export function RouteSteps() {
  const t = useTranslations('home.redesign.how');
  const steps = useTranslations('home.how.steps');
  return (
    <section className="bg-site-dark py-24 text-site-on-dark lg:py-32">
      <Container>
        <Reveal className="mb-16 grid items-end gap-6 lg:grid-cols-[7fr_5fr] lg:gap-16">
          <SplitTitle text={t('title')} className="font-display text-4xl leading-[1.08] sm:text-5xl" />
          <p className="rv max-w-md text-site-on-dark-muted">{t('text')}</p>
        </Reveal>
        <Reveal className="steps-wrap relative">
          <div data-draw-box className="steps-line" aria-hidden="true">
            <svg viewBox="0 0 1000 22" preserveAspectRatio="none" className="h-[22px] w-full overflow-visible">
              <path className="route-path-ghost" d="M11 11 H 989" />
              <ScrollDrawPath d="M11 11 H 989" className="route-path" />
            </svg>
          </div>
          <ol className="steps">
            {STEP_KEYS.map((key, i) => (
              <li key={key} className="rv relative" style={{ '--d': `${i * 120}ms` } as CSSProperties}>
                <span aria-hidden className={`step-marker ${i === STEP_KEYS.length - 1 ? 'is-last' : ''}`} />
                <span className="text-sm font-semibold tabular-nums text-site-gold">{i + 1}</span>
                <h3 className="mt-2 mb-2.5 font-display text-xl">{steps(`${key}.title`)}</h3>
                <p className="text-[0.95rem] text-site-on-dark-muted">{steps(`${key}.text`)}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </Container>
    </section>
  );
}
