/**
 * How long personal data is kept (GDPR storage limitation, Art. 5(1)(e)). Each value is an env var
 * so the periods can change without code. TODO(decision D-26): management and the lawyer confirm
 * these defaults and the privacy policy states the same numbers.
 */
export interface RetentionPolicy {
  /** Quotes and checkouts that never became a booking (abandoned price checks). */
  unbookedDays: number;
  /** Website messages (contact, business, event enquiries). */
  enquiryMonths: number;
  /** Notification log (who was emailed when). */
  notificationMonths: number;
  /**
   * Bookings: personal data removed this long after pickup. Reference, date and amount stay
   * (Bookkeeping Act: 5 years from the end of the financial year, so 6 years after the trip is safe).
   * Customers are anonymised once all their bookings are, and the audit log is trimmed to the same age.
   */
  bookingYears: number;
}

function int(name: string, fallback: number): number {
  const v = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(v) || v < 1) throw new Error(`${name} must be a whole number ≥ 1`);
  return v;
}

export function retentionPolicy(): RetentionPolicy {
  return {
    unbookedDays: int('RETENTION_UNBOOKED_DAYS', 30),
    enquiryMonths: int('RETENTION_ENQUIRY_MONTHS', 24),
    notificationMonths: int('RETENTION_NOTIFICATION_MONTHS', 12),
    bookingYears: int('RETENTION_BOOKING_YEARS', 6),
  };
}

/** Cut-off dates for a policy, relative to `now`. */
export function cutoffs(p: RetentionPolicy, now = new Date()) {
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
  const monthsAgo = (m: number) => {
    const d = new Date(now);
    d.setUTCMonth(d.getUTCMonth() - m);
    return d;
  };
  return {
    unbooked: daysAgo(p.unbookedDays),
    enquiries: monthsAgo(p.enquiryMonths),
    notifications: monthsAgo(p.notificationMonths),
    bookings: monthsAgo(p.bookingYears * 12),
  };
}
