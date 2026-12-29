/** Queue names and job payloads. The API adds jobs with the same names (keep in sync). */
export const QUEUE_EMAIL = 'email';

export interface EmailJob {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template: string; // e.g. "booking-received", "booking-confirmed"
  bookingId?: string;
}

/** Housekeeping jobs scheduled by the worker itself (GDPR retention). Not used by the API. */
export const QUEUE_MAINTENANCE = 'maintenance';

/** Web Push to a staff user's devices (driver app). Same payload as apps/api/src/push/push.ts. */
export const QUEUE_PUSH = 'push';

export interface PushJob {
  userId: string;
  app: 'driver' | 'dashboard';
  template: string; // e.g. "push-ride-offer"
  bookingId?: string;
  title: string;
  body: string;
  url: string;
  tag: string;
  ttlSeconds: number;
}

/**
 * Automatic dispatch (docs/dispatch.md). The API adds "open" (new ride) and "advance" (a driver declined);
 * the worker adds "expire" (job id = offer id), "escalate" and its own minute "sweep".
 */
export const QUEUE_DISPATCH = 'dispatch';
export type DispatchJob =
  | { kind: 'open'; bookingId: string; force?: boolean }
  | { kind: 'advance'; bookingId: string }
  | { kind: 'expire'; offerId: string }
  | { kind: 'escalate'; bookingId: string }
  | { kind: 'sweep' };
