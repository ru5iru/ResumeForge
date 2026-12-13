/* global self, caches, URL, fetch, Response, Request */
// ResumeForge versioned app-shell Service Worker (RF-138, RF-203, RF-204)
// Same-origin GET-only caching; requires a secure context (HTTPS or localhost).
//
// The production build stamps BUILD_ID and the precache list from the hashed build output
// (tools/vite-shell-precache.mjs). The ~120 MB BusyTeX assets are NOT cached here: the page
// verifies their SHA-256 digests and reports progress into the `resumeforge-compiler-*` cache,
// which this worker serves from.

const SHELL_CACHE_PREFIX = 'resumeforge-shell-';
const BUILD_ID = '__RF_BUILD_ID__';
const SHELL_CACHE_NAME = `${SHELL_CACHE_PREFIX}${BUILD_ID}`;
const COMPILER_CACHE_PREFIX = 'resumeforge-compiler-';

const BUILD_PRECACHE_URLS = /* __RF_PRECACHE_URLS__ */ null;

// Unstamped (development) fallback; production always has the generated list.
const SHELL_PRECACHE_URLS = BUILD_PRECACHE_URLS || [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-512.svg',
  './icons/icon-maskable.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE_NAME)
      .then((cache) =>
        cache.addAll(SHELL_PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))),
      ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'RESUMEFORGE_ACTIVATE_UPDATE') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith(SHELL_CACHE_PREFIX) &&
                key !== SHELL_CACHE_NAME &&
                !key.startsWith(COMPILER_CACHE_PREFIX),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      // Control the page that registered us so offline readiness is real without a reload.
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(SHELL_CACHE_NAME);
        const fallback = await cache.match('./index.html');
        return fallback || Response.error();
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request);
    }),
  );
});
