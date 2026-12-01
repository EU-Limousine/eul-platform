import { ArrowRight, Luggage, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PublicCategoryDto } from '@eul/api-client';
import { Rail } from '@/components/motion/rail';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import SitePhoto from '@/components/site-photo';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';
import { fleetImage } from '../content';

/** Classes the booking flow cannot price yet; their card asks for a quote instead. */
const QUOTE_ONLY = ['LUXURY_COACH'];

/** Vehicle classes from the API on a draggable rail. No classes → section hidden. */
export function FleetRail({ categories }: { categories: PublicCategoryDto[] }) {
  const t = useTranslations('home.redesign.fleet');
  const f = useTranslations('home.fleet');
  if (categories.length === 0) return null;

  return (
    <section id="fleet" className="scroll-mt-24 bg-site-card py-24 lg:py-32">
      <Container>
        <Rail
          label={t('railLabel')}
          prevLabel={t('prev')}
          nextLabel={t('next')}
          head={
            <Reveal>
              <SplitTitle text={t('title')} className="font-display text-4xl text-text sm:text-5xl" />
              <p className="rv mt-3 max-w-lg text-text-muted">{t('text')}</p>
            </Reveal>
          }
        >
          {categories.map((c) => {
            const quote = QUOTE_ONLY.includes(c.code);
            return (
              <li key={c.id} className="flex flex-col overflow-hidden rounded-card border border-border bg-site-card">
                <div className="relative aspect-[16/10] bg-site-dark">
                  <SitePhoto src={fleetImage(c.code)} alt="" fill sizes="380px" className="object-cover" draggable={false} />
                </div>
                <div className="flex flex-1 flex-col gap-4 p-6">
                  <div>
                    <h3 className="font-display text-2xl text-text">{c.name}</h3>
                    {c.exampleModel && <p className="mt-0.5 text-sm text-text-muted">{f('orSimilar', { model: c.exampleModel })}</p>}
                  </div>
                  <dl className="grid grid-cols-2 border-t border-border text-sm">
                    <div className="py-3">
                      <dt className="flex items-center gap-1.5 text-text-muted"><Users size={14} aria-hidden /> {f('seatsLabel')}</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">{f('seats', { count: c.maxPassengers })}</dd>
                    </div>
                    {c.luggageNote && (
                      <div className="border-l border-border py-3 pl-4">
                        <dt className="flex items-center gap-1.5 text-text-muted"><Luggage size={14} aria-hidden /> {f('luggageLabel')}</dt>
                        <dd className="mt-0.5 font-semibold">{c.luggageNote}</dd>
                      </div>
                    )}
                  </dl>
                  <Link href={quote ? '/contact' : '/book'} className="btn btn-dark mt-auto w-full">
                    {quote ? t('quote') : t('book')}
                  </Link>
                </div>
              </li>
            );
          })}
        </Rail>
        <p className="mt-6 text-sm text-text-muted">
          {f('note')}{' '}
          <Link href="/fleet" className="link-line font-semibold text-text">
            {t('all')} <ArrowRight size={15} aria-hidden />
          </Link>
        </p>
      </Container>
    </section>
  );
}
