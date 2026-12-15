import type { CSSProperties, ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { ScrollDrawPath } from '@/components/motion/scroll-draw';
import { SplitTitle } from '@/components/motion/split-title';
import { JsonLd } from '@/components/seo/json-ld';
import SitePhoto from '@/components/site-photo';
import { Link } from '@/i18n/navigation';
import { SITE_URL } from '@/lib/page-metadata';
import { Container } from '../ui';

/**
 * Building blocks for the content pages (services, business, fleet, about, FAQ, contact…),
 * in the redesign (designs/website-layout-draft). Tokens only; motion via <Reveal>.
 */

export interface Crumb {
  href?: string;
  label: string;
}

/** "Home / Services / Airport transfers". The last crumb is the current page (no link). */
export function Breadcrumbs({ items, tone = 'dark' }: { items: Crumb[]; tone?: 'dark' | 'light' }) {
  const t = useTranslations('pages.common');
  const locale = useLocale();
  const dark = tone === 'dark';
  // Same trail for search engines (BreadcrumbList); the current page has no URL.
  const trail = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      ...(c.href ? { item: `${SITE_URL}/${locale}${c.href === '/' ? '' : c.href}` } : {}),
    })),
  };
  return (
    <nav aria-label={t('breadcrumbs')} className={`text-[0.85rem] ${dark ? 'text-site-on-dark-muted' : 'text-text-muted'}`}>
      <ol className="flex flex-wrap items-center gap-2">
        {items.map((c, i) => (
          <li key={c.label} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="opacity-50">/</span>}
            {c.href ? (
              <Link href={c.href} className={dark ? 'hover:text-site-on-dark' : 'hover:text-text'}>
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className={dark ? 'text-site-on-dark' : 'text-text'}>
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
      <JsonLd data={trail} />
    </nav>
  );
}

/**
 * Dark page header: breadcrumbs, a large title that rises word by word, intro text and actions.
 * `image` is a full-width photo behind the text, darkened so the text stays readable
 * (SitePhoto: a plain dark header until the file exists). `footer` sits under a hairline at the
 * bottom (e.g. three short facts). `eyebrow` is kept for compatibility; no label is shown above titles.
 */
export function PageHero({
  title,
  text,
  image,
  imagePosition = 'center',
  crumbs,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  image?: string;
  /** CSS object-position for the photo, e.g. '70% center' to keep the subject on the right. */
  imagePosition?: string;
  crumbs?: Crumb[];
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="hero-glow relative isolate overflow-hidden bg-site-dark text-site-on-dark">
      {image && (
        <>
          <SitePhoto src={image} alt="" fill priority sizes="100vw" className="-z-10 object-cover" style={{ objectPosition: imagePosition }} />
          {/* Phones: even veil (text runs full width). Desktop: solid behind the text, photo shows on the right. */}
          <div aria-hidden className="absolute inset-0 -z-10 bg-site-dark/75 lg:hidden" />
          <div aria-hidden className="absolute inset-0 -z-10 hidden bg-gradient-to-r from-site-dark via-site-dark/80 to-site-dark/25 lg:block" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-site-dark to-transparent" />
        </>
      )}
      <Container className={`relative flex flex-col py-16 sm:py-20 ${image ? 'min-h-[480px] sm:min-h-[560px] lg:min-h-[620px]' : ''}`}>
        {crumbs && <Breadcrumbs items={crumbs} />}
        <Reveal className="mt-auto pt-14">
          <SplitTitle as="h1" text={title} className="max-w-[14em] font-display text-[2.6rem] leading-[1.04] sm:text-6xl lg:text-7xl" />
          {text && (
            <p className="rv mt-6 max-w-2xl text-lg leading-relaxed text-site-on-dark-muted" style={{ '--d': '400ms' } as CSSProperties}>
              {text}
            </p>
          )}
          {children && (
            <div className="rv mt-9 flex flex-wrap gap-3" style={{ '--d': '600ms' } as CSSProperties}>
              {children}
            </div>
          )}
          {footer && (
            <div className="rv mt-12 border-t border-site-line-dark pt-6" style={{ '--d': '800ms' } as CSSProperties}>
              {footer}
            </div>
          )}
        </Reveal>
      </Container>
    </section>
  );
}

const TONES = {
  surface: 'bg-site-surface text-text',
  warm: 'bg-site-warm text-text',
  white: 'bg-site-card text-text',
  dark: 'bg-site-dark text-site-on-dark',
} as const;

/** Section with an optional title (left) and intro (right). */
export function Section({
  id,
  title,
  intro,
  children,
  tone = 'surface',
}: {
  id?: string;
  title?: string;
  intro?: string;
  children: ReactNode;
  tone?: keyof typeof TONES;
}) {
  return (
    <section id={id} className={`section-tone-${tone} scroll-mt-24 py-20 lg:py-28 ${TONES[tone]}`}>
      <Container>
        {(title || intro) && (
          <Reveal className="mb-12 grid items-end gap-6 lg:grid-cols-[7fr_5fr] lg:gap-16">
            {title ? <SplitTitle text={title} className="font-display text-3xl leading-[1.1] sm:text-[2.75rem]" /> : <span />}
            {intro && <p className={`rv max-w-md ${tone === 'dark' ? 'text-site-on-dark-muted' : 'text-text-muted'}`}>{intro}</p>}
          </Reveal>
        )}
        {children}
      </Container>
    </section>
  );
}

/** Short points with a tick, separated by hairlines (two columns on wide screens). */
export function CheckList({ items }: { items: string[] }) {
  return (
    <Reveal as="ul" className="grid border-t border-border sm:grid-cols-2 sm:gap-x-12">
      {items.map((item, i) => (
        <li key={item} className="rv flex gap-4 border-b border-border py-5" style={{ '--d': `${(i % 6) * 70}ms` } as CSSProperties}>
          <Check size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-site-gold-text" />
          <span className="leading-relaxed">{item}</span>
        </li>
      ))}
    </Reveal>
  );
}

/** Points with a title and a sentence each. For lists that are not a sequence (use Steps for those). */
export function PointList({ items, tone = 'light' }: { items: { title: string; text: string }[]; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark';
  const line = dark ? 'border-site-line-dark' : 'border-border';
  return (
    <Reveal as="ul" className={`grid border-t ${line} md:grid-cols-3`}>
      {items.map((p, i) => (
        <li
          key={p.title}
          className={`rv border-b ${line} py-7 md:pr-8 ${i % 3 !== 0 ? `md:border-l md:pl-8 ${line}` : ''}`}
          style={{ '--d': `${i * 90}ms` } as CSSProperties}
        >
          <span aria-hidden className="mb-4 block h-px w-8 bg-site-gold" />
          <h3 className="font-display text-xl">{p.title}</h3>
          <p className={`mt-2 leading-relaxed ${dark ? 'text-site-on-dark-muted' : 'text-text-muted'}`}>{p.text}</p>
        </li>
      ))}
    </Reveal>
  );
}

/** A real sequence: numbered steps on the route line, which draws itself while scrolling. */
export function Steps({ items }: { items: { title: string; text: string }[] }) {
  return (
    <Reveal className="steps-wrap steps-light relative">
      <div data-draw-box className="steps-line" aria-hidden="true">
        <svg viewBox="0 0 1000 22" preserveAspectRatio="none" className="h-[22px] w-full overflow-visible">
          <path className="route-path-ghost" d="M11 11 H 989" />
          <ScrollDrawPath d="M11 11 H 989" className="route-path" />
        </svg>
      </div>
      <ol className="steps" style={{ '--n': items.length } as CSSProperties}>
        {items.map((s, i) => (
          <li key={s.title} className="rv relative" style={{ '--d': `${i * 120}ms` } as CSSProperties}>
            <span aria-hidden className={`step-marker ${i === items.length - 1 ? 'is-last' : ''}`} />
            <span className="text-sm font-semibold tabular-nums text-site-gold-text">{i + 1}</span>
            <h3 className="mt-2 mb-2.5 font-display text-xl">{s.title}</h3>
            <p className="text-[0.95rem] leading-relaxed text-text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </Reveal>
  );
}

export interface Faq {
  q: string;
  a: string;
}

/** Native <details> accordion (works without JavaScript, keyboard accessible); opens smoothly where supported. */
export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="faq border-t border-border">
      {items.map((f) => (
        <details key={f.q} className="group border-b border-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 font-display text-lg leading-snug text-text [&::-webkit-details-marker]:hidden">
            {f.q}
            <span aria-hidden className="faq-pm relative size-5 shrink-0" />
          </summary>
          <p className="max-w-[62ch] pr-12 pb-6 leading-relaxed text-text-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

/** schema.org FAQPage for search engines (only for questions shown on the page). */
export function FaqJsonLd({ items }: { items: Faq[] }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  // JSON.stringify output is safe in a script tag once "<" is escaped.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

const CTA_PATH = 'M-20 100 C 360 100, 520 30, 860 40 S 1300 90, 1460 60';

/** Closing call to action at the bottom of every content page, with the route line underneath. */
export function CtaBand({ secondaryHref = '/contact' }: { secondaryHref?: string }) {
  const t = useTranslations('pages.common.cta');
  return (
    <section data-draw-box className="relative overflow-hidden bg-site-dark text-site-on-dark">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] w-full overflow-visible">
        <path className="route-path-ghost" d={CTA_PATH} />
        <ScrollDrawPath d={CTA_PATH} className="route-path" />
      </svg>
      <Container className="relative grid items-end gap-10 py-24 lg:grid-cols-[7fr_5fr] lg:py-28">
        <Reveal>
          <SplitTitle text={t('title')} className="font-display text-4xl leading-[1.05] sm:text-6xl" />
        </Reveal>
        <Reveal>
          <p className="rv mb-6 text-site-on-dark-muted">{t('text')}</p>
          <div className="rv flex flex-wrap gap-3 lg:justify-end">
            <Link href="/book" className="btn btn-gold">
              {t('book')} <ArrowRight size={16} aria-hidden className="btn-ico" />
            </Link>
            <Link href={secondaryHref} className="btn btn-ghost-dark">
              {t('contact')}
            </Link>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

/** Editorial row: photo on one side, text on the other; alternate with `flip`. */
export function PhotoRow({ image, flip = false, children }: { image: string; flip?: boolean; children: ReactNode }) {
  return (
    <Reveal as="article" className="grid items-center gap-10 border-t border-border py-12 first:border-t-0 lg:grid-cols-12 lg:gap-16 lg:py-16">
      <div className={`rv-clip relative aspect-[16/10] overflow-hidden rounded-sm bg-site-dark lg:col-span-7 ${flip ? 'lg:order-2' : ''}`}>
        <SitePhoto src={image} alt="" fill sizes="(min-width: 1024px) 58vw, 100vw" className="photo-zoom object-cover" />
      </div>
      <div className="lg:col-span-5">{children}</div>
    </Reveal>
  );
}

