import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Reveal } from '@/components/motion/reveal';
import { SplitTitle } from '@/components/motion/split-title';
import { FaqList, type Faq } from '@/components/page/blocks';
import { Link } from '@/i18n/navigation';
import { Container } from '../../ui';

const GROUPS = ['booking', 'prices', 'airport', 'changes'] as const;

/** The first question of four FAQ groups, with a link to the full FAQ. */
export function FaqTeaser() {
  const t = useTranslations('home.redesign.faq');
  const faq = useTranslations('pages.faq');
  const items = GROUPS.map((g) => (faq.raw(`groups.${g}.items`) as Faq[])[0]).filter((x): x is Faq => !!x);
  return (
    <section className="bg-site-card py-24 lg:py-32">
      <Container className="grid items-start gap-12 lg:grid-cols-[5fr_7fr] lg:gap-24">
        <Reveal>
          <SplitTitle text={t('title')} className="font-display text-4xl leading-[1.08] text-text sm:text-5xl" />
          <p className="rv mt-5 mb-7 text-text-muted">{t('text')}</p>
          <div className="rv">
            <Link href="/faq" className="link-line font-semibold text-text">
              {t('link')} <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </Reveal>
        <Reveal>
          <div className="rv">
            <FaqList items={items} />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
