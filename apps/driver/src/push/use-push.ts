import { useCallback, useEffect, useState } from 'react';
import { http, usePushPublicKey } from '@eul/api-client';
import { isIphone } from '@/install/install-rules';
import { isStandalone } from '@/install/use-install';
import { base64UrlToBytes, pushState, type PushState } from './push-rules';

const hasPushApi = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!hasPushApi()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function save(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  await http<void>('/push/subscriptions', {
    method: 'POST',
    body: JSON.stringify({ endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth }, app: 'driver' }),
  });
}

/** On logout: this phone stops getting the driver's pushes (the next person to log in may be someone else). */
export async function forgetThisDevice(): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await http<void>('/push/subscriptions', { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => undefined);
    await sub.unsubscribe();
  } catch {
    // never block logout
  }
}

/** Ride notifications on this phone: current state, turn on, and re-save on every app start. */
export function usePush(): { state: PushState | 'loading'; enable: () => Promise<void>; error: string | null } {
  const key = usePushPublicKey({ query: { staleTime: Infinity } });
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const publicKey = key.data?.publicKey ?? null;

  // Re-save the subscription on start: the API may have removed it, or the phone may have renewed it.
  useEffect(() => {
    void currentSubscription().then(async (sub) => {
      setSubscribed(sub !== null);
      if (sub && Notification.permission === 'granted') await save(sub).catch(() => undefined);
    });
  }, []);

  const enable = useCallback(async () => {
    setError(null);
    if (!publicKey) return;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setSubscribed(false);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }));
      await save(sub);
      setSubscribed(true);
    } catch {
      setError('failed');
    }
  }, [publicKey]);

  if (key.isPending || subscribed === null) return { state: 'loading', enable, error };
  const state = pushState({
    hasPushApi: hasPushApi(),
    iphone: isIphone(navigator.userAgent),
    standalone: isStandalone(),
    serverKey: publicKey !== null,
    permission: hasPushApi() ? Notification.permission : 'default',
    subscribed,
  });
  return { state, enable, error };
}
