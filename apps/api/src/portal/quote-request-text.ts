/**
 * The text of a portal quote request as staff read it in Enquiries and the email
 * (no trip columns on enquiries: the team books it from the dashboard's order form).
 * Pure function so it is tested without Nest.
 */
export interface QuoteRequestText {
  className: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupAt: Date;
  passengers: number;
  passengerName?: string;
  notes?: string;
  bookedBy: string;
  companyName: string;
}

export function copenhagenDateTime(at: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Copenhagen',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(at);
}

export function quoteRequestText(q: QuoteRequestText): string {
  const lines = [
    `Quote request from the business portal (${q.companyName}).`,
    '',
    `Class: ${q.className}`,
    `Pickup: ${q.pickupAddress}`,
    `Destination: ${q.dropoffAddress}`,
    `When: ${copenhagenDateTime(q.pickupAt)}`,
    `Passengers: ${q.passengers}`,
  ];
  if (q.passengerName) lines.push(`Guest: ${q.passengerName}`);
  lines.push(`Requested by: ${q.bookedBy}`);
  if (q.notes) lines.push('', 'Notes:', q.notes);
  lines.push('', 'Price it and book it on the account (Business clients → the client → Book rides), then reply to the requester.');
  return lines.join('\n');
}
