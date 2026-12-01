import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CursorPreview } from '@/components/motion/cursor-preview';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import { SERVICE_PAGES } from '@/components/page/services-data';
import SitePhoto, { photoExists } from '@/components/site-photo';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';

/** Airport transfers as a large featured block, the other six services as an editorial list. */
export function ServicesShowcase() {
  const t = useTranslations('home.redesign.services');
  const items = useTranslations('pages.services.items');
  const [airport, ...rest] = SERVICE_PAGES;
  if (!airport) return null;
  const included = (items.raw('airport.included') as string[]).slice(0, 4);

  return (
    <section id="services" className="scroll-mt-24 bg-site-surface py-24 lg:py-32">
      <Container>
        <Reveal className="mb-14 grid items-end gap-6 lg:grid-cols-[7fr_5fr] lg:gap-16">
          <SplitTitle text={t('title')} className="font-display text-4xl leading-[1.08] text-text sm:text-5xl" />
          <p className="rv max-w-md text-text-muted">{t('text')}</p>
        </Reveal>

        <Reveal className="grid items-center gap-10 border-b border-border pb-14 lg:grid-cols-2 lg:gap-20" as="article">
          <div className="rv-clip relative aspect-[5/4] overflow-hidden rounded-sm bg-site-dark">
            <SitePhoto src="/images/site/home-airport.jpg" alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="photo-zoom object-cover" />
          </div>
          <div>
            <SplitTitle as="h3" text={items('airport.title')} className="font-display text-4xl text-text sm:text-5xl" />
            <p className="rv mt-5 text-lg leading-relaxed text-text-muted">{items('airport.hero')}</p>
            <ul className="rv mt-7 space-y-3">
              {included.map((line) => (
                <li key={line} className="flex items-baseline gap-3">
                  <span aria-hidden className="size-2.5 shrink-0 translate-y-px rounded-full border-[1.5px] border-site-dark" />
                  {line}
                </li>
              ))}
            </ul>
            <div className="rv mt-8 flex flex-wrap gap-3">
              <Link href="/book" className="btn btn-dark">
                {t('featuredCta')} <ArrowRight size={16} aria-hidden className="btn-ico" />
              </Link>
              <Link href={`/services/${airport.slug}`} className="btn btn-ghost-light">
                {t('featuredMore')}
              </Link>
            </div>
          </div>
        </Reveal>

        <CursorPreview>
          <ul aria-label={t('moreLabel')}>
            {rest.map((s) => (
              <li key={s.slug} className="svc-row border-b border-border" data-preview={s.image && photoExists(s.image) ? s.image : ''}>
                <Link href={`/services/${s.slug}`} className="grid grid-cols-[1fr_auto] items-center gap-6 py-7 md:grid-cols-[5fr_6fr_auto]">
                  <h3 className="svc-title font-display text-2xl text-text sm:text-4xl">{items(`${s.key}.title`)}</h3>
                  <p className="col-span-2 row-start-2 text-text-muted md:col-span-1 md:row-start-auto">{items(`${s.key}.short`)}</p>
                  <span aria-hidden className="svc-arrow grid size-11 place-items-center rounded-full border border-border">
                    <ArrowUpRight size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </CursorPreview>
      </Container>
    </section>
  );
}
