'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { MapPin, Plane, TrainFront } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { PlaceSuggestionDto } from '@eul/api-client';
import { placeDetails, searchPlaces } from './api';
import type { Place } from './draft';
import { fieldClass } from './ui';
import { MAX } from '@/lib/input-rules';

const newSession = () => crypto.randomUUID().replace(/-/g, '');

/**
 * Shown as soon as the field is clicked, before anything is typed. Each is looked up through the
 * same address search (English names: they match on Google and in the offline dev list).
 */
const POPULAR = [
  { key: 'airport', query: 'Copenhagen Airport', Icon: Plane },
  { key: 'station', query: 'Copenhagen Central Station', Icon: TrainFront },
  { key: 'nyhavn', query: 'Nyhavn', Icon: MapPin },
] as const;

type Item = { id: string; main: string; secondary?: string; Icon?: (typeof POPULAR)[number]['Icon']; pick: () => void };

/** Address search through our API (Google Places on the server). Keyboard: ↑ ↓ Enter Esc. */
export function PlaceInput({
  id,
  label,
  value,
  onChange,
  error,
  tone = 'light',
}: {
  id: string;
  label: string;
  value?: Place;
  onChange: (place: Place | undefined) => void;
  error?: string;
  /** "dark" for the hero booking forms on dark backgrounds. */
  tone?: 'light' | 'dark';
}) {
  const dark = tone === 'dark';
  const t = useTranslations('booking.journey');
  const locale = useLocale();
  const listId = useId();
  const [text, setText] = useState(value?.address ?? '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionDto[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [failed, setFailed] = useState(false);
  const [focused, setFocused] = useState(false);
  const session = useRef(newSession());
  /** True while a choice is being looked up: the label shown meanwhile must not start a new search. */
  const picking = useRef(false);

  useEffect(() => setText(value?.address ?? ''), [value?.address]);

  // Search 250 ms after typing stops; cancel older requests.
  useEffect(() => {
    if (picking.current || (value && text === value.address)) return;
    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchPlaces(text.trim(), session.current, locale, controller.signal)
        .then((found) => {
          setSuggestions(found);
          setActive(-1);
          setOpen(true);
          setFailed(false);
        })
        .catch(() => !controller.signal.aborted && setFailed(true));
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text, value, locale]);

  async function choose(s: PlaceSuggestionDto) {
    picking.current = true;
    setOpen(false);
    setText(s.mainText);
    try {
      const place = await placeDetails(s.placeId, session.current, locale);
      onChange(place);
      setText(place.address);
    } catch {
      setFailed(true);
    } finally {
      session.current = newSession(); // a session ends with the details call
      picking.current = false;
    }
  }

  async function choosePopular(query: string, label: string) {
    picking.current = true;
    setOpen(false);
    setText(label);
    try {
      const [first] = await searchPlaces(query, session.current, locale);
      if (first) return await choose(first);
      setFailed(true);
    } catch {
      setFailed(true);
    }
    picking.current = false;
  }

  // Nothing typed yet → popular places; otherwise the search results.
  const showPopular = !value && text.trim().length < 2;
  const items: Item[] = showPopular
    ? POPULAR.map((p) => ({ id: p.key, main: t(`popular.${p.key}`), Icon: p.Icon, pick: () => void choosePopular(p.query, t(`popular.${p.key}`)) }))
    : suggestions.map((s) => ({ id: s.placeId, main: s.mainText, secondary: s.secondaryText ?? undefined, pick: () => void choose(s) }));
  const listOpen = (open || (focused && showPopular)) && items.length > 0;

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!listOpen) {
      if (e.key === 'ArrowDown' && items.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActive(0);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      items[active]?.pick();
    } else if (e.key === 'Escape') {
      setOpen(false);
      setFocused(false);
    }
  }

  const shownError = error ?? (failed ? t('searchFailed') : undefined);

  return (
    <div className="relative space-y-1.5">
      <label htmlFor={id} className={dark ? 'block text-xs font-medium text-site-on-dark-muted' : 'block text-sm font-medium text-text'}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={listOpen}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={!!shownError}
        aria-describedby={shownError ? `${id}-error` : undefined}
        placeholder={t('addressPlaceholder')}
        maxLength={MAX.place}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange(undefined); // typing again clears the chosen place
        }}
        onKeyDown={onKeyDown}
        onFocus={() => {
          setFocused(true);
          setActive(-1);
          if (!value) setOpen(true);
        }}
        onClick={() => !value && setOpen(true)}
        onBlur={() =>
          window.setTimeout(() => {
            setOpen(false);
            setFocused(false);
          }, 150)
        }
        className={
          dark
            ? 'w-full rounded-control border border-site-line-dark bg-site-dark-3 px-3 py-2.5 text-sm text-site-on-dark placeholder:text-site-on-dark-muted'
            : fieldClass
        }
      />
      {listOpen && (
        <ul id={listId} role="listbox" className="absolute top-full z-30 mt-1 max-h-80 w-full overflow-auto rounded-control border border-border bg-surface py-1 shadow-xl">
          {showPopular && (
            <li role="presentation" className="px-3 pt-2 pb-1 text-xs font-medium text-text-muted">
              {t('popular.title')}
            </li>
          )}
          {items.map((item, i) => (
            <li
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                item.pick();
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 ${i === active ? 'bg-canvas' : ''}`}
            >
              {item.Icon ? <item.Icon size={16} aria-hidden className="mt-0.5 shrink-0 text-site-gold-strong" /> : <MapPin size={16} aria-hidden className="mt-0.5 shrink-0 text-text-muted" />}
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-text">{item.main}</span>
                {item.secondary && <span className="block truncate text-xs text-text-muted">{item.secondary}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && suggestions.length === 0 && text.trim().length >= 2 && !failed && (
        <p className="text-xs text-text-muted">{t('noResults')}</p>
      )}
      {shownError && (
        <p id={`${id}-error`} role="alert" className={dark ? 'text-sm text-site-gold' : 'text-sm text-danger'}>
          {shownError}
        </p>
      )}
    </div>
  );
}
