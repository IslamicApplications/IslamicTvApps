// Service Worker for the Islamic TV app (Network-First)
const CACHE_NAME = 'islamic-tv-v1';

const ESSENTIAL_ASSETS = [
  './',
  './index.html',
  './favicon.svg',
  './logo.svg',
  './manifest.webmanifest',
  './hadith/v3/index.json'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ESSENTIAL_ASSETS).catch((err) => {
        console.warn('Cache addAll non-critical skip:', err);
      });
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('Purging old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // The Quran API and its audio streams (and the English translations') go straight to the network (recitations are large, streamed in parts)
  if (url.hostname.endsWith('quran.com') || url.hostname.endsWith('quranicaudio.com') || url.hostname.endsWith('qurancentral.com') || url.hostname.endsWith('islamic.network')) return;
  // The update check must always reach the network
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sync.json')) return;

  // Network-First for HTML navigation and JS/CSS assets so updates reflect immediately
  if (event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then((cached) => cached || caches.match('./index.html'));
        })
    );
    return;
  }

  // Cache-First for static images, audio and the Hadith library chunks (they never change)
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return networkResponse;
      }).catch(() => {
        return new Response('', { status: 408, statusText: 'Offline' });
      });
    })
  );
});

// Tapping a prayer or reminder notification brings the app back to the front
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => 'focus' in client);
      return open ? open.focus() : self.clients.openWindow(self.registration.scope);
    })
  );
});
