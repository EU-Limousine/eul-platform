/*
 * Driver app service worker (docs/driver-app.md).
 * Makes the app installable, shows a simple page when offline, and shows push notifications.
 * It never caches API answers or passenger data: rides always come fresh from the API.
 * A push only says "something changed"; the open app then reloads its data (push is never the source of truth).
 */
const SHELL = 'eul-driver-shell-v2';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll([OFFLINE_URL, '/icons/icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Only page loads are handled: online → network, offline → the offline page.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});

// Push: generic text only (title, body, url, tag), set by the API. Details are loaded by the app.
self.addEventListener('push', (event) => {
  let msg = { title: 'EU Limousine', body: 'Open the app for details.', url: '/', tag: 'eul' };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    // no or bad payload: show the generic text
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(msg.title, {
        body: msg.body,
        tag: msg.tag,
        renotify: true,
        requireInteraction: msg.tag.startsWith('offer-'),
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: { url: msg.url },
      }),
      // Tell open app windows to reload their data now.
      self.clients.matchAll({ type: 'window' }).then((wins) => wins.forEach((w) => w.postMessage({ type: 'push', tag: msg.tag }))),
    ]),
  );
});

// Tap on a notification: focus the open app (and show the right screen), or open it.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin);
  if (url.origin !== self.location.origin) return; // never open other sites
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (win) {
        win.postMessage({ type: 'open', url: url.pathname });
        return win.focus();
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
