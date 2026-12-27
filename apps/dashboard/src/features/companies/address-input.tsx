import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { placesAutocomplete, placesDetails, type PlaceSuggestionDto } from '@eul/api-client';
import { useTranslation } from 'react-i18next';
import { inputClass } from '@/shared/ui/form';

export interface Place {
  address: string;
  lat: number;
  lng: number;
}

const newSession = () => crypto.randomUUID().replace(/-/g, '');

/**
 * Address search through our API (Google Places on the server, a small offline list in development).
 * A combobox: type, then ↑ ↓ Enter, or click. The chosen place carries its coordinates.
 */
export function AddressInput({
  id,
  label,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const listId = useId();
  const [text, setText] = useState(value?.address ?? '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionDto[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [failed, setFailed] = useState(false);
  const session = useRef(newSession());
  const picking = useRef(false);

  // Show a place chosen from outside (e.g. copied from the previous vehicle). When the place is
  // cleared because the user started typing, keep what they typed.
  useEffect(() => {
    if (value) setText(value.address);
  }, [value]);

  // Search 250 ms after typing stops; cancel older requests.
  useEffect(() => {
    if (picking.current || (value && text === value.address)) return;
    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      placesAutocomplete({ q: text.trim(), session: session.current, lang: 'en' }, { signal: controller.signal })
        .then((found) => {
          setSuggestions(found);
          setActive(-1);
          setOpen(true);
          setFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text, value]);

  async function choose(s: PlaceSuggestionDto) {
    picking.current = true;
    setOpen(false);
    setText(s.mainText);
    try {
      const place = await placesDetails(s.placeId, { session: session.current, lang: 'en' });
      onChange({ address: place.address, lat: place.lat, lng: place.lng });
      setText(place.address);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      session.current = newSession(); // a session ends with the details call
      picking.current = false;
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      const s = suggestions[active];
      if (s) void choose(s);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const shownError = error ?? (failed ? t('companies.order.addressFailed') : undefined);
  const listOpen = open && suggestions.length > 0;

  return (
    <div className="relative space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={listOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={listOpen && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={!!shownError}
        autoComplete="off"
        className={inputClass}
        value={text}
        placeholder={t('companies.order.addressPlaceholder')}
        maxLength={120}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange(null); // typing again means the old place no longer applies
        }}
        onKeyDown={onKeyDown}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
      />
      {listOpen && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-control border border-border bg-surface py-1 shadow-lg">
          {suggestions.map((s, i) => (
            <li
              key={s.placeId}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`cursor-pointer px-3 py-2 text-sm ${i === active ? 'bg-canvas' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void choose(s)}
            >
              <div className="font-medium">{s.mainText}</div>
              {s.secondaryText && <div className="text-xs text-text-muted">{s.secondaryText}</div>}
            </li>
          ))}
        </ul>
      )}
      {shownError && (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {shownError}
        </p>
      )}
    </div>
  );
}
