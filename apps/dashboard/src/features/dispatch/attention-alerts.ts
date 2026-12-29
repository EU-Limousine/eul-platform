import { useEffect, useRef, useState } from 'react';

/**
 * Desktop alert when more rides need attention (CLAUDE.md 4.2 step 7). Works while the dashboard is open in a tab.
 * Text is generic: no customer names or addresses (CLAUDE.md 4.6).
 */
export function useAttentionAlerts(count: number | undefined, text: (count: number) => string): {
  permission: NotificationPermission | 'unsupported';
  enable: () => void;
  announcement: string;
} {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(supported ? Notification.permission : 'unsupported');
  const [announcement, setAnnouncement] = useState('');
  const previous = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (count === undefined) return;
    const before = previous.current;
    previous.current = count;
    if (before === undefined || count <= before) return; // first load or fewer: no alert
    const message = text(count);
    setAnnouncement(message); // screen readers (ARIA live region)
    if (supported && Notification.permission === 'granted') {
      const n = new Notification('EU Limousine', { body: message, tag: 'needs-attention', icon: '/brand/logo-temp.png' });
      n.onclick = () => {
        window.focus();
        window.location.assign('/bookings?tab=attention');
      };
    }
  }, [count, supported, text]);

  const enable = () => {
    if (!supported) return;
    void Notification.requestPermission().then(setPermission);
  };
  return { permission, enable, announcement };
}
