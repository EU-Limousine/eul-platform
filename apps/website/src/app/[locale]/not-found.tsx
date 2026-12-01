import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Container, GoldLink, OutlineLink } from '@/components/ui';

/** 404 in the visitor's language, with a way home and a way to book. */
export default function NotFound() {
  const t = useTranslations('pages.errors');
  return (
    <main className="flex min-h-[80vh] items-center bg-site-dark py-24 text-site-on-dark">
      <Container>
        <svg viewBox="0 0 640 120" aria-hidden="true" className="route-draw-on-load mb-12 w-full max-w-[640px] overflow-visible">
          <path className="route-path" pathLength={1} d="M20 80 C 120 80, 180 30, 300 40" />
          <path className="route-path-ghost" d="M330 44 C 420 54, 520 100, 620 70" />
          <circle className="route-pick" cx="20" cy="80" r="9" />
          <circle cx="620" cy="70" r="9" fill="none" stroke="rgb(243 241 236 / 0.3)" strokeWidth="1.5" strokeDasharray="3 4" />
        </svg>
        <h1 className="max-w-[12em] font-display text-5xl leading-[1.05] sm:text-6xl">{t('notFoundTitle')}</h1>
        <p className="mt-6 max-w-md text-lg text-site-on-dark-muted">{t('notFoundText')}</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <GoldLink href="/book">
            {t('book')} <ArrowRight size={16} aria-hidden className="btn-ico" />
          </GoldLink>
          <OutlineLink href="/">{t('home')}</OutlineLink>
        </div>
      </Container>
    </main>
  );
}
