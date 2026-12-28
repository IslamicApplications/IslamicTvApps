// Service Worker for the Islamic TV app (Network-First for app shell, Cache-First for same-origin media/data)
const CACHE_NAME = 'islamic-tv-v2';

const ESSENTIAL_ASSETS = [
  './',
  './index.html',
  './favicon.svg',
  './logo.svg',
  './icon-512.png',
  './manifest.webmanifest',
  './hadith/v3/index.json',
  './audio/adhan_makkah.mp3',
  './audio/iqamah_makkah.mp3',
  './audio/dua_makkah.mp3'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // Cache each essential asset independently so one slow audio file never blocks install
      Promise.allSettled(ESSENTIAL_ASSETS.map((asset) => cache.add(asset)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Bypass all third-party audio streams and APIs (Quran.com, Quran Central, mp3quran.net,
  // Islamic Network, Internet Archive, QuranEnc, EveryAyah, etc.) so large streams and
  // Range requests never bloat the cache or fail. Only cache same-origin requests and Google Fonts.
  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!isSameOrigin && !isGoogleFont) return;

  // Never intercept Range requests (browser audio scrubbing/streaming) or the update check
  if (event.request.headers.has('range')) return;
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

  // Cache-First for static images, bundled Azan/Du'a/Iqamah audio, Google Fonts and Hadith library chunks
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
