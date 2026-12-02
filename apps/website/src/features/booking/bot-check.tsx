'use client';

import { useEffect, useRef } from 'react';
import { SITE_KEY, loadTurnstile, turnstileEnabled } from '@/components/page/turnstile';

/**
 * Cloudflare Turnstile for the booking flow. Quotes and checkouts are requested automatically
 * (also when a price expires), so a visible checkbox per request would not work. Instead one widget
 * is mounted for the whole flow and `botToken()` asks it for a fresh single-use token before each
 * protected API call. Cloudflare only shows the widget when it needs the visitor to interact.
 */

const TIMEOUT_MS = 30_000;

let widgetId: string | null = null;
let markReady: () => void = () => {};
let ready = new Promise<void>((resolve) => (markReady = resolve));
let pending: { resolve: (token: string) => void; reject: (error: Error) => void } | null = null;
let chain: Promise<unknown> = Promise.resolve();

function fetchToken(): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending = null;
      reject(new Error('Bot check timed out'));
    }, TIMEOUT_MS);
    ready
      .then(() => {
        if (!widgetId || !window.turnstile) throw new Error('Bot check not available');
        pending = {
          resolve: (token) => (clearTimeout(timer), resolve(token)),
          reject: (error) => (clearTimeout(timer), reject(error)),
        };
        window.turnstile.reset(widgetId);
        window.turnstile.execute(widgetId);
      })
      .catch((error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      });
  });
}

/**
 * A fresh token for the `x-turnstile-token` header, or undefined when the bot check is off (local dev)
 * or could not run. Without a token the API answers 403 and the step shows its error message.
 * Calls are queued: one token per request, never shared.
 */
export function botToken(): Promise<string | undefined> {
  if (!turnstileEnabled) return Promise.resolve(undefined);
  const next = chain.then(fetchToken, fetchToken).then(
    (token) => token,
    () => undefined,
  );
  chain = next;
  return next;
}

/** Mount once inside the booking flow. */
export function BookingBotCheck({ language }: { language: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!turnstileEnabled || !box.current) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return;
        widgetId = window.turnstile.render(box.current, {
          sitekey: SITE_KEY,
          language,
          execution: 'execute',
          appearance: 'interaction-only',
          callback: (token: string) => {
            pending?.resolve(token);
            pending = null;
          },
          'error-callback': () => {
            pending?.reject(new Error('Bot check failed'));
            pending = null;
          },
        });
        markReady();
      })
      .catch(() => markReady()); // widgetId stays null → fetchToken fails fast, the API answers 403
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
      widgetId = null;
      ready = new Promise<void>((resolve) => (markReady = resolve));
    };
  }, [language]);

  if (!turnstileEnabled) return null;
  return <div ref={box} className="mt-6 flex justify-center" />;
}
