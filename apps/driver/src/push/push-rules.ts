/** Web Push helpers for the driver app (docs/driver-app.md, phase 2). Pure, so they can be tested. */

/** The VAPID public key comes as base64url; PushManager.subscribe wants the raw bytes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * What the notification card shows:
 * - install-first: iPhone only gets push once the app is on the home screen
 * - unsupported: this browser can't do push
 * - off-by-server: push not set up on the server yet (no VAPID key)
 * - blocked: the driver said no; only the phone's settings can undo that
 * - off / on
 */
export type PushState = 'unsupported' | 'install-first' | 'off-by-server' | 'blocked' | 'off' | 'on';

export function pushState(env: {
  hasPushApi: boolean;
  iphone: boolean;
  standalone: boolean;
  serverKey: boolean;
  permission: 'default' | 'granted' | 'denied';
  subscribed: boolean;
}): PushState {
  if (env.iphone && !env.standalone) return 'install-first'; // Safari only offers push to home-screen apps
  if (!env.hasPushApi) return 'unsupported';
  if (!env.serverKey) return 'off-by-server';
  if (env.permission === 'denied') return 'blocked';
  return env.permission === 'granted' && env.subscribed ? 'on' : 'off';
}
