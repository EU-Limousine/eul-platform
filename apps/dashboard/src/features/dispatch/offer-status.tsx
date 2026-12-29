import { Ban, Check, Clock, Eye, Send, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Offer status with colour AND icon AND text (CLAUDE.md accessibility rule). Offer statuses, not booking statuses. */
const OFFER: Record<string, { icon: LucideIcon; className: string }> = {
  SENT: { icon: Send, className: 'border-warning/40 bg-warning-bg' },
  VIEWED: { icon: Eye, className: 'border-warning/40 bg-warning-bg' },
  ACCEPTED: { icon: Check, className: 'border-success/30 bg-success-bg' },
  DECLINED: { icon: X, className: 'border-danger/40 bg-danger-bg' },
  EXPIRED: { icon: Clock, className: 'border-border bg-canvas text-text-muted' },
  CLOSED: { icon: Ban, className: 'border-border bg-canvas text-text-muted' },
};

export function OfferStatus({ status }: { status: string }) {
  const { t } = useTranslation();
  const config = OFFER[status] ?? { icon: Send, className: 'border-border bg-canvas' };
  const Icon = config.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${config.className}`}>
      <Icon size={13} aria-hidden />
      {t(`dispatch.offerStatus.${status}`)}
    </span>
  );
}
