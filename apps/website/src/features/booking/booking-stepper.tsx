import { useTranslations } from 'next-intl';

export const STEPS = ['journey', 'vehicle', 'details', 'payment'] as const;
export type Step = (typeof STEPS)[number];

/** journey → vehicle → details → payment → confirmation (D-18). Confirmation is its own page. */
export function BookingStepper({ current }: { current: Step }) {
  const t = useTranslations('booking.steps');
  const index = STEPS.indexOf(current);
  const progress = index / STEPS.length;
  return (
    <div className="relative">
      {/* The route line fills as the customer moves through the steps; confirmation is the drop-off dot. */}
      <span aria-hidden className="absolute top-[9px] right-[calc(20%-8px)] left-2 h-0.5 bg-border">
        <span className="absolute inset-0 origin-left bg-site-dark transition-transform duration-700" style={{ transform: `scaleX(${progress})` }} />
      </span>
      <ol className="relative grid grid-cols-5 text-xs sm:text-sm" aria-label={t('label')}>
        {[...STEPS, 'confirmation' as const].map((step, i) => {
          const state = i < index ? 'done' : i === index ? 'current' : 'todo';
          const last = i === STEPS.length;
          return (
            <li key={step} className="flex flex-col gap-2" aria-current={state === 'current' ? 'step' : undefined}>
              <span
                aria-hidden
                className={`size-[18px] rounded-full border-[1.5px] transition-colors duration-500 ${
                  last ? 'border-site-gold-strong bg-site-surface' : state === 'todo' ? 'border-border bg-site-surface' : state === 'done' ? 'border-site-dark bg-site-dark' : 'border-site-dark bg-site-surface ring-4 ring-site-dark/10'
                }`}
              />
              <span className={`${state === 'current' ? 'font-semibold text-text' : 'text-text-muted'} ${state === 'current' ? '' : 'max-sm:sr-only'}`}>
                <span className="sr-only">{t('stepOf', { step: i + 1, total: STEPS.length + 1 })} </span>
                {t(step)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
