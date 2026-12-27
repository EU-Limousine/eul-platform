import { TIME_ZONE } from '../../common/time';

/**
 * "We have booked your rides" for a business client's order on account (docs/business-accounts.md).
 * One email per order, listing every vehicle. Never says "confirmed": chauffeur details follow per ride.
 * TODO(content): final wording and translations for all 7 languages; English is the fallback.
 */
export interface OrderReceivedRide {
  reference: string;
  pickupAt: Date;
  pickupAddress: string;
  dropoffAddress: string;
  categoryName: string;
  passengers: number;
  passengerName: string | null;
  amountMinor: number;
}

export interface OrderReceivedData {
  language: string;
  bookerName: string;
  companyName: string;
  orderReference: string;
  costCentre: string | null;
  currency: string;
  rides: OrderReceivedRide[];
}

const BRAND = 'EU Limousine';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function renderOrderReceived(d: OrderReceivedData): { subject: string; text: string; html: string } {
  const locale = d.language === 'en' ? 'en-GB' : d.language;
  const when = new Intl.DateTimeFormat(locale, {
    timeZone: TIME_ZONE,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: d.currency });
  const total = d.rides.reduce((sum, r) => sum + r.amountMinor, 0);
  const count = d.rides.length;

  const subject = `${BRAND}: ${count === 1 ? 'ride' : `${count} rides`} booked for ${d.companyName} (${d.orderReference})`;
  const lines = [
    `Dear ${d.bookerName},`,
    '',
    `Thank you. We have booked the following ${count === 1 ? 'ride' : 'rides'} on the account of ${d.companyName}.`,
    'You will receive the chauffeur’s details for each ride once a chauffeur has been assigned.',
    '',
    `Order reference: ${d.orderReference}`,
    ...(d.costCentre ? [`Cost centre / PO: ${d.costCentre}`] : []),
    '',
    ...d.rides.flatMap((r, i) => [
      `${i + 1}. ${r.categoryName} – booking ${r.reference}`,
      `   Pickup: ${when.format(r.pickupAt)}`,
      `   From: ${r.pickupAddress}`,
      `   To: ${r.dropoffAddress}`,
      `   Passengers: ${r.passengers}${r.passengerName ? ` (${r.passengerName})` : ''}`,
      `   Price: ${money.format(r.amountMinor / 100)}`,
      '',
    ]),
    `Total: ${money.format(total / 100)}, invoiced to ${d.companyName}.`,
    '',
    BRAND,
  ];
  const text = lines.join('\n');
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#0f1f2d;line-height:1.5">${lines
    .map((line) => (line ? `<p style="margin:0 0 4px">${escapeHtml(line)}</p>` : '<br>'))
    .join('')}</body></html>`;
  return { subject, text, html };
}
