/**
 * Length limits and character rules for every field on the website. They match the API's own checks
 * (DTOs in apps/api), which run again on the server: these only stop wrong input while typing.
 */
export const MAX = {
  name: 120,
  email: 200,
  phone: 20,
  company: 160,
  reference: 14, // EUL- + up to 10
  flight: 8,
  message: 4000,
  notes: 1000,
  place: 120, // address search text (the API's search limit)
  honeypot: 200,
} as const;

// Control characters (except tab and new line), which no one types on purpose.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** One-line text such as a name: no control characters or angle brackets, one line, cut at max. */
export function cleanLine(value: string, max: number): string {
  return value.replace(CONTROL, '').replace(/[\r\n\t]/g, ' ').replace(/[<>]/g, '').slice(0, max);
}

/** Multi-line text such as a message: keeps new lines, removes control characters, cut at max. */
export function cleanText(value: string, max: number): string {
  return value.replace(CONTROL, '').slice(0, max);
}

/** Email: no spaces, cut at max. */
export function cleanEmail(value: string): string {
  return value.replace(/\s/g, '').replace(CONTROL, '').slice(0, MAX.email);
}

/** Phone: digits, spaces, ( ) - and one + at the start only. */
export function cleanPhone(value: string): string {
  return value
    .replace(/[^\d ()+-]/g, '')
    .replace(/(?!^)\+/g, '')
    .slice(0, MAX.phone);
}

/** Flight number: letters and digits, upper case (e.g. SK1234). */
export function cleanFlight(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, MAX.flight);
}

/** Booking reference: EUL-ABC123 style. */
export function cleanReference(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, MAX.reference);
}
