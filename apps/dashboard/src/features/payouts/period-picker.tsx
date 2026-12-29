import { useTranslation } from 'react-i18next';
import { inputClass } from '@/shared/ui/form';
import { openPicker } from '@/shared/lib/open-picker';
import { copenhagenToday } from '@/shared/lib/format';
import { PRESETS, presetPeriod, type Period } from './periods';

/** Quick periods (this week, last week, …) plus free from/to dates. Weeks run Monday–Sunday. */
export function PeriodPicker({ value, onChange, idPrefix }: { value: Period; onChange: (p: Period) => void; idPrefix: string }) {
  const { t } = useTranslation();
  const today = copenhagenToday();
  const active = PRESETS.find((p) => {
    const x = presetPeriod(p, today);
    return x.from === value.from && x.to === value.to;
  });
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-wrap gap-1" role="group" aria-label={t('payouts.period.label')}>
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={active === p}
            onClick={() => onChange(presetPeriod(p, today))}
            className={`rounded-control border px-3 py-1.5 text-sm ${active === p ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}
          >
            {t(`payouts.period.${p}`)}
          </button>
        ))}
      </div>
      <label className="text-sm" htmlFor={`${idPrefix}-from`}>
        <span className="mb-1 block text-xs text-text-muted">{t('payouts.period.from')}</span>
        <input
          id={`${idPrefix}-from`}
          type="date"
          className={inputClass}
          value={value.from}
          max={value.to}
          onClick={openPicker}
          onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })}
        />
      </label>
      <label className="text-sm" htmlFor={`${idPrefix}-to`}>
        <span className="mb-1 block text-xs text-text-muted">{t('payouts.period.to')}</span>
        <input
          id={`${idPrefix}-to`}
          type="date"
          className={inputClass}
          value={value.to}
          min={value.from}
          onClick={openPicker}
          onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })}
        />
      </label>
    </div>
  );
}
