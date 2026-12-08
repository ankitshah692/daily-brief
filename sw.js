'use strict';

const CACHE_NAME = 'morning-brief-v1.0.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './archive.html',
  './assets/css/styles.css',
  './assets/js/config.js',
  './assets/js/theme.js',
  './assets/js/diagrams.js',
  './assets/js/app.js',
  './assets/js/archive.js',
  './manifest.webmanifest',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldHandleRequest(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) return true;
  if (
    url.origin === 'https://raw.githubusercontent.com' &&
    url.pathname.endsWith('.json')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('fetch', (event) => {
  if (!shouldHandleRequest(event.request)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.ok) {
          cache.put(event.request, networkResponse.clone()).catch(() => {});
        }
        return networkResponse;
      } catch {
        const cached = await cache.match(event.request);
        if (cached) return cached;

        if (event.request.mode === 'navigate') {
          const url = new URL(event.request.url);
          const fallbackPath = url.pathname.endsWith('archive.html')
            ? './archive.html'
            : './index.html';
          const shell = await cache.match(fallbackPath);
          if (shell) return shell;
        }

        return new Response('Offline — content unavailable.', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })()
  );
});
