/*
 * Driver app service worker (docs/driver-app.md).
 * Phase 1: makes the app installable and shows a simple page when offline.
 * It never caches API answers or passenger data: rides always come fresh from the API.
 * Phase 2 adds the push handlers here.
 */
const SHELL = 'eul-driver-shell-v1';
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
