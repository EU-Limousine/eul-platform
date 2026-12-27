import type { ReactNode } from 'react';

/** Centred card used by every portal screen. */
export function PortalCard({ eyebrow, title, text, children }: { eyebrow: string; title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-5 py-14 sm:py-20">
      <p className="text-sm font-medium text-site-gold-text">{eyebrow}</p>
      <h1 className="mt-2 font-display text-3xl text-text sm:text-4xl">{title}</h1>
      {text && <p className="mt-3 text-text-muted">{text}</p>}
      <div className="mt-8 rounded-card border border-border bg-surface p-6 sm:p-8">{children}</div>
    </div>
  );
}
