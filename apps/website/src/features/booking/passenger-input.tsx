'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';

export const MIN_PASSENGERS = 1;
export const MAX_PASSENGERS = 60;

const clamp = (n: number) => Math.min(MAX_PASSENGERS, Math.max(MIN_PASSENGERS, Math.round(n)));

/**
 * Passenger count with − / + buttons. The field can be cleared while typing (so "1" can be typed
 * after deleting a "2" — the old field turned that into "11"); only whole numbers 1–60 reach the
 * booking, and an empty field goes back to the last number on blur.
 */
export function PassengerInput({
  id,
  value,
  onChange,
  tone = 'light',
  invalid = false,
  describedBy,
}: {
  id: string;
  value: number;
  onChange: (passengers: number) => void;
  tone?: 'light' | 'dark';
  invalid?: boolean;
  describedBy?: string;
}) {
  const t = useTranslations('booking.journey');
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const dark = tone === 'dark';
  const box = dark
    ? 'border-site-line-dark bg-site-dark-3 text-site-on-dark'
    : 'border-border bg-surface text-text aria-[invalid=true]:border-danger';
  const button = dark
    ? 'text-site-on-dark-muted hover:text-site-gold disabled:opacity-30'
    : 'text-text-muted hover:text-text disabled:opacity-30';

  function step(by: number) {
    onChange(clamp(value + by));
  }

  return (
    <div aria-invalid={invalid} className={`flex w-full items-stretch overflow-hidden rounded-control border focus-within:ring-2 focus-within:ring-site-gold ${box}`}>
      <button type="button" onClick={() => step(-1)} disabled={value <= MIN_PASSENGERS} aria-label={t('fewer')} aria-controls={id} className={`grid w-10 shrink-0 place-items-center ${button}`}>
        <Minus size={16} aria-hidden />
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={text}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
          setText(digits);
          const n = Number(digits);
          if (digits && n >= MIN_PASSENGERS) onChange(clamp(n));
        }}
        // Select the number on focus and on click (a click would otherwise drop the caret in the
        // middle), so typing replaces it: deleting "2" and typing "1" can never give "12" or "21".
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.currentTarget.select()}
        onBlur={() => setText(String(value))}
        className={`w-full min-w-0 bg-transparent text-center tabular-nums outline-none ${dark ? 'py-2.5 text-sm' : 'py-3 text-base'}`}
      />
      <button type="button" onClick={() => step(1)} disabled={value >= MAX_PASSENGERS} aria-label={t('more')} aria-controls={id} className={`grid w-10 shrink-0 place-items-center ${button}`}>
        <Plus size={16} aria-hidden />
      </button>
    </div>
  );
}
