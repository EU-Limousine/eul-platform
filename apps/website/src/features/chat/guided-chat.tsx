'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, MessageCircle, Phone, PlaneLanding, PlaneTakeoff, MapPin, RotateCcw, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { EnquiryForm } from '@/components/page/enquiry-form';
import { COMPANY } from '@/config/site';
import { placeDetails, searchPlaces } from '@/features/booking/api';
import { saveDraft, type Place } from '@/features/booking/draft';
import { copenhagenToday } from '@/features/booking/format';
import { PassengerInput } from '@/features/booking/passenger-input';
import { useRouter } from '@/i18n/navigation';
import { hasWhatsApp, whatsappUrl } from '@/lib/whatsapp';
import { openPicker } from '@/lib/open-picker';

type Step = 'menu' | 'trip' | 'when' | 'faq' | 'answer' | 'message';
type Trip = 'fromAirport' | 'toAirport' | 'other';
type Line = { from: 'bot' | 'you'; text: string };
type FaqGroup = { title: string; items: { q: string; a: string }[] };

/** Same query as "Popular places" in the booking form: matches on Google and in the offline dev list. */
const AIRPORT_QUERY = 'Copenhagen Airport';

/**
 * Guided chat: buttons and a few fields, no AI and no free-text answers, so it can never promise
 * anything the booking system doesn't. It leads to the booking form (prefilled), the FAQ answers,
 * an enquiry to the team by email, WhatsApp or a phone call.
 */
export function GuidedChat({ onClose }: { onClose: () => void }) {
  const t = useTranslations('chat');
  const faq = useTranslations('pages.faq');
  const locale = useLocale();
  const router = useRouter();
  const groups = Object.values(faq.raw('groups') as Record<string, FaqGroup>);

  const [step, setStep] = useState<Step>('menu');
  const [lines, setLines] = useState<Line[]>([{ from: 'bot', text: t('greeting') }]);
  const [trip, setTrip] = useState<Trip>('other');
  const [group, setGroup] = useState<FaqGroup | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [passengers, setPassengers] = useState(1);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  // Block body on purpose: newer Chrome returns a Promise from scrollIntoView, and an effect may
  // only return a clean-up function (returning the Promise crashed the panel).
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [lines, step]);

  function say(you: string, bot: string, next: Step) {
    setLines((l) => [...l, { from: 'you', text: you }, { from: 'bot', text: bot }]);
    setStep(next);
  }

  function restart() {
    setLines([{ from: 'bot', text: t('greeting') }]);
    setStep('menu');
    setGroup(null);
  }

  async function airport(): Promise<Place | undefined> {
    const session = crypto.randomUUID().replace(/-/g, '');
    const [first] = await searchPlaces(AIRPORT_QUERY, session, locale);
    return first ? placeDetails(first.placeId, session, locale) : undefined;
  }

  /** Saves what the customer chose and opens the booking form; the other address is entered there. */
  async function toBooking() {
    setBusy(true);
    let cph: Place | undefined;
    if (trip !== 'other') cph = await airport().catch(() => undefined);
    saveDraft({
      passengers,
      date: date || undefined,
      time: time || undefined,
      ...(trip === 'fromAirport' && cph ? { pickup: cph } : {}),
      ...(trip === 'toAirport' && cph ? { dropoff: cph } : {}),
      quote: undefined,
      quoteId: undefined,
      categoryId: undefined,
    });
    setBusy(false);
    onClose();
    router.push('/book');
  }

  const chip = 'inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-2 text-sm text-text hover:border-text';

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-3 bg-site-dark px-5 py-4 text-site-on-dark">
        <div>
          <h2 id="chat-title" className="font-display text-lg leading-tight">{COMPANY.name}</h2>
          <p className="text-xs text-site-on-dark-muted">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-1">
          {step !== 'menu' && (
            <button type="button" onClick={restart} aria-label={t('restart')} className="grid size-9 place-items-center rounded-full hover:bg-white/10">
              <RotateCcw size={16} aria-hidden />
            </button>
          )}
          <button type="button" onClick={onClose} aria-label={t('close')} className="grid size-9 place-items-center rounded-full hover:bg-white/10">
            <X size={18} aria-hidden />
          </button>
        </div>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto bg-canvas px-4 py-4" aria-live="polite">
        {lines.map((l, i) => (
          <p
            key={i}
            className={
              l.from === 'bot'
                ? 'max-w-[85%] rounded-2xl rounded-tl-sm bg-surface px-3.5 py-2.5 text-sm text-text shadow-sm'
                : 'ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-site-dark px-3.5 py-2.5 text-sm text-site-on-dark'
            }
          >
            {l.text}
          </p>
        ))}

        {step === 'menu' && (
          <Choices>
            <button type="button" className={chip} onClick={() => say(t('menu.book'), t('where'), 'trip')}>
              <ArrowRight size={15} aria-hidden /> {t('menu.book')}
            </button>
            <button type="button" className={chip} onClick={() => say(t('menu.faq'), t('faqIntro'), 'faq')}>
              {t('menu.faq')}
            </button>
            <button type="button" className={chip} onClick={() => say(t('menu.message'), t('messageIntro'), 'message')}>
              {t('menu.message')}
            </button>
            {hasWhatsApp && (
              <a className={chip} href={whatsappUrl(t('whatsappText'))} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={15} aria-hidden /> {t('menu.whatsapp')}
              </a>
            )}
            {COMPANY.phone && (
              <a className={chip} href={`tel:${COMPANY.phone.replace(/\s/g, '')}`}>
                <Phone size={15} aria-hidden /> {t('menu.call')}
              </a>
            )}
          </Choices>
        )}

        {step === 'trip' && (
          <Choices>
            {([
              ['fromAirport', PlaneLanding],
              ['toAirport', PlaneTakeoff],
              ['other', MapPin],
            ] as const).map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                className={chip}
                onClick={() => {
                  setTrip(key);
                  say(t(`trip.${key}`), t('when'), 'when');
                }}
              >
                <Icon size={15} aria-hidden /> {t(`trip.${key}`)}
              </button>
            ))}
          </Choices>
        )}

        {step === 'when' && (
          <div className="space-y-3 rounded-2xl bg-surface p-4 shadow-sm">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium text-text">
                {t('date')}
                <input type="date" onClick={openPicker} min={copenhagenToday()} value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-control border border-border bg-surface px-2.5 py-2 text-sm" />
              </label>
              <label className="space-y-1 text-xs font-medium text-text">
                {t('time')}
                <input type="time" onClick={openPicker} value={time} onChange={(e) => setTime(e.target.value)} className="w-full rounded-control border border-border bg-surface px-2.5 py-2 text-sm" />
              </label>
            </div>
            <div className="space-y-1">
              <label htmlFor="chat-passengers" className="text-xs font-medium text-text">{t('passengers')}</label>
              <div className="max-w-[160px]">
                <PassengerInput id="chat-passengers" value={passengers} onChange={setPassengers} />
              </div>
            </div>
            <button type="button" disabled={busy} onClick={() => void toBooking()} className="btn btn-dark w-full justify-center disabled:opacity-60">
              {busy ? t('opening') : t('seePrices')} <ArrowRight size={16} aria-hidden className="btn-ico" />
            </button>
            <p className="text-xs text-text-muted">{t(trip === 'other' ? 'handoffBoth' : 'handoffOne')}</p>
          </div>
        )}

        {step === 'faq' && (
          <Choices>
            {groups.map((g) => (
              <button
                key={g.title}
                type="button"
                className={chip}
                onClick={() => {
                  setGroup(g);
                  say(g.title, t('faqPick'), 'answer');
                }}
              >
                {g.title}
              </button>
            ))}
          </Choices>
        )}

        {step === 'answer' && group && (
          <Choices>
            {group.items.map((item) => (
              <button
                key={item.q}
                type="button"
                className={`${chip} text-left`}
                onClick={() => setLines((l) => [...l, { from: 'you', text: item.q }, { from: 'bot', text: item.a }])}
              >
                {item.q}
              </button>
            ))}
            <button type="button" className={chip} onClick={() => say(t('otherTopic'), t('faqIntro'), 'faq')}>
              {t('otherTopic')}
            </button>
            <button type="button" className={chip} onClick={() => say(t('menu.message'), t('messageIntro'), 'message')}>
              {t('notAnswered')}
            </button>
          </Choices>
        )}

        {step === 'message' && (
          <div className="rounded-2xl bg-surface p-4 shadow-sm">
            <EnquiryForm type="GENERAL" topic="Chat" compact idPrefix="chat" />
          </div>
        )}
        <div ref={end} />
      </div>
    </div>
  );
}

function Choices({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2 pt-1">{children}</div>;
}
