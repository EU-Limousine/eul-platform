/** Times are shown in Copenhagen time (CLAUDE.md 4.4), whatever time zone the phone is set to. */
const TZ = 'Europe/Copenhagen';

const dayTime = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const timeOnly = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "Mon 4 Jan, 10:00" */
export function formatPickup(iso: string): string {
  return dayTime.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso));
}

/** Server time minus phone time, measured when the answer arrived (CLAUDE.md 4.4: never trust the phone clock alone). */
export function clockOffset(serverTimeIso: string, receivedAtMs: number): number {
  return new Date(serverTimeIso).getTime() - receivedAtMs;
}

/** Whole seconds left, never below 0. */
export function secondsLeft(expiresAtIso: string, offsetMs: number, phoneNowMs: number): number {
  return Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - (phoneNowMs + offsetMs)) / 1000));
}

/** 75 → "1:15", 3725 → "1:02:05" */
export function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
