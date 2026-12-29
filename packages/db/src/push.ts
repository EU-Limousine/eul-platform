/**
 * Web Push rules (docs/driver-app.md), shared by the API (subscriptions) and the worker (dispatch offers). Pure.
 *
 * The worker POSTs to the subscription's endpoint, so only the browsers' real push services are accepted:
 * anything else would let a caller make our worker call any URL (SSRF).
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge, Samsung, Android
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/, // Safari on iPhone, iPad and Mac
  /^[a-z0-9-]+\.notify\.windows\.com$/, // Edge on Windows (older)
];

export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && !url.port && !url.username && PUSH_HOSTS.some((h) => h.test(url.hostname));
}

/** What a push shows. Never names, phone numbers or addresses (CLAUDE.md 4.6): the app loads the details. */
export interface PushMessage {
  title: string;
  body: string;
  /** Path inside the app to open on tap, e.g. "/" or "/offers/<id>". */
  url: string;
  /** Same tag = the newer notification replaces the older one on the phone. */
  tag: string;
  /** Seconds the push service keeps trying to deliver (an offer is useless after it expires). */
  ttlSeconds: number;
}

export type PushKind = 'test' | 'ride-offer' | 'ride-cancelled';

export function pushMessage(kind: PushKind, ref?: { id: string; ttlSeconds?: number }): PushMessage {
  switch (kind) {
    case 'test':
      return { title: 'EU Limousine', body: 'Notifications are working. You will be told here about new rides.', url: '/', tag: 'test', ttlSeconds: 300 };
    case 'ride-offer':
      return { title: 'New ride available', body: 'Open the app to see the ride and accept it.', url: ref ? `/offers/${ref.id}` : '/', tag: ref ? `offer-${ref.id}` : 'offer', ttlSeconds: ref?.ttlSeconds ?? 120 };
    case 'ride-cancelled':
      return { title: 'Ride update', body: 'One of your rides has changed. Open the app for details.', url: '/', tag: ref ? `ride-${ref.id}` : 'ride', ttlSeconds: 3600 };
  }
}
