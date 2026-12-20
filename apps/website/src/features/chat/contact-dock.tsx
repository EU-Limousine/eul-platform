'use client';

import { useEffect, useRef, useState } from 'react';
import { MessagesSquare, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { hasWhatsApp, whatsappUrl } from '@/lib/whatsapp';
import { GuidedChat } from './guided-chat';

/**
 * Floating buttons, bottom right on every page: WhatsApp (opens a chat with a prefilled message)
 * and the guided chat. Sits under the cookie banner (z-40 < z-50) and clear of the scroll road.
 * Hidden on phones inside the booking flow, where it would cover the Continue buttons.
 */
export function ContactDock() {
  const t = useTranslations('chat');
  const [open, setOpen] = useState(false);
  // '' until the page is interactive: the dock only appears once its buttons work, so an early
  // click is never lost. The page link helps the team see what the customer was looking at.
  const [pageUrl, setPageUrl] = useState('');
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const path = usePathname();
  // On phones the booking flow's buttons run the full width at the bottom: keep the dock out of the way there.
  const inBooking = path.startsWith('/book');

  useEffect(() => {
    setPageUrl(window.location.href.split('?')[0] ?? '');
  }, [path]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  if (!pageUrl) return null;
  const whatsappText = `${t('whatsappText')}\n\n${pageUrl}`;

  return (
    <>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-modal="false"
          aria-labelledby="chat-title"
          tabIndex={-1}
          className="fixed right-3 bottom-24 z-40 h-[min(600px,calc(100dvh-8rem))] w-[min(380px,calc(100vw-1.5rem))] overflow-hidden rounded-card border border-border bg-surface shadow-2xl outline-none sm:right-12"
        >
          <GuidedChat onClose={close} />
        </div>
      )}

      <div className={`fixed right-3 bottom-5 z-40 items-center gap-3 sm:right-12 ${inBooking ? 'hidden sm:flex' : 'flex'}`}>
        {hasWhatsApp && (
          <a
            href={whatsappUrl(whatsappText)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('whatsappLabel')}
            title={t('whatsappLabel')}
            className="grid size-14 place-items-center rounded-full bg-[#128C7E] text-white shadow-lg transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-site-gold focus-visible:ring-offset-2"
          >
            <WhatsAppIcon />
          </a>
        )}
        <button
          ref={launcher}
          type="button"
          onClick={() => (open ? close() : setOpen(true))}
          aria-expanded={open}
          aria-label={open ? t('close') : t('open')}
          className="flex h-14 items-center gap-2 rounded-full bg-site-dark px-5 text-sm font-medium text-site-on-dark shadow-lg transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-site-gold focus-visible:ring-offset-2"
        >
          {open ? <X size={20} aria-hidden /> : <MessagesSquare size={20} aria-hidden className="text-site-gold" />}
          <span className="hidden sm:inline">{open ? t('close') : t('open')}</span>
        </button>
      </div>
    </>
  );
}

/** WhatsApp's own mark (WhatsApp teal #128C7E: white on it passes the 3:1 contrast for icons; not a site token). */
function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden fill="currentColor">
      <path d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3Zm0 23.4c-2.1 0-4.1-.6-5.8-1.6l-.4-.2-3.8 1.2 1.2-3.7-.3-.4c-1.2-1.8-1.8-3.8-1.8-5.9C5.1 9.9 10 5.2 16 5.2s10.9 4.7 10.9 10.6S22 26.4 16 26.4Zm6-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.8 5 .8.3 1.4.5 1.9.7.8.3 1.6.2 2.2.1.7-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4Z" />
    </svg>
  );
}
