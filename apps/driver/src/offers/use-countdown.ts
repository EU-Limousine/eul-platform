import { useEffect, useState } from 'react';
import { secondsLeft } from '@/shared/time';

/** Seconds left on an offer, ticking once a second, based on the server clock. */
export function useCountdown(expiresAt: string, offsetMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return secondsLeft(expiresAt, offsetMs, now);
}
