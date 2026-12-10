/* global self, caches, URL, fetch, Response */
// ResumeForge versioned app-shell Service Worker (RF-138)
// Same-origin GET-only caching; requires a secure context (HTTPS or localhost).

const SHELL_CACHE_PREFIX = 'resumeforge-shell-';
const SHELL_CACHE_NAME = `${SHELL_CACHE_PREFIX}v1`;
const COMPILER_CACHE_PREFIX = 'resumeforge-compiler-';

const SHELL_PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './icons/icon-maskable.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE_NAME).then((cache) => cache.addAll(SHELL_PRECACHE_URLS)));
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
      ),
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
