import type { CSSProperties } from 'react';
import { ArrowRight, BellRing, CalendarClock, DoorOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import SitePhoto from '@/components/site-photo';
import { Link } from '@/i18n/navigation';
import { Container } from '../ui';

const ICONS = [BellRing, DoorOpen, CalendarClock];

/** Business page: hotels and concierges. Photo left; how booking for guests works today, right. */
export function HotelsSection() {
  const t = useTranslations('pages.business');
  const points = t.raw('hotelsPoints') as { title: string; text: string }[];
  return (
    <section className="section-tone-warm bg-site-warm py-20 text-text lg:py-28">
      <Container className="grid items-center gap-12 lg:grid-cols-[5fr_7fr] lg:gap-20">
        <Reveal>
          <div className="rv-clip relative aspect-[4/5] overflow-hidden rounded-sm bg-site-dark">
            <SitePhoto src="/images/site/hotels-concierge.jpg" alt="" fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-site-dark/70 to-transparent" />
          </div>
        </Reveal>
        <Reveal>
          <SplitTitle text={t('hotelsTitle')} className="font-display text-4xl leading-[1.08] sm:text-5xl" />
          <p className="rv mt-5 max-w-xl text-lg leading-relaxed text-text-muted">{t('hotelsText')}</p>
          <ul className="mt-10 space-y-7">
            {points.map((p, i) => {
              const Icon = ICONS[i % ICONS.length] ?? BellRing;
              return (
                <li key={p.title} className="rv flex gap-5" style={{ '--d': `${200 + i * 120}ms` } as CSSProperties}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full border border-site-gold-strong/50 bg-site-card text-site-gold-text">
                    <Icon size={20} strokeWidth={1.75} aria-hidden />
                  </span>
                  <span>
                    <span className="block font-semibold">{p.title}</span>
                    <span className="mt-1 block leading-relaxed text-text-muted">{p.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="rv mt-10 flex flex-wrap gap-3" style={{ '--d': '600ms' } as CSSProperties}>
            <Link href="/book" className="btn btn-dark">
              {t('hotelsBook')} <ArrowRight size={16} aria-hidden className="btn-ico" />
            </Link>
            <a href="#enquiry" className="btn btn-ghost-light">
              {t('formTitle')}
            </a>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
