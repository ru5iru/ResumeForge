'use strict';

const CACHE_NAME = 'resumeforge-rf009-v1';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './offline-client.js',
  './worker.js',
  './busytex_pipeline.js',
  './busytex.js',
  './busytex.wasm',
  './texlive-basic.js',
  './texlive-basic.data',
  './fixtures/sample-resume.tex',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Never intercept or proxy cross-origin requests; never cache non-GET or user uploads.
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request);
    }),
  );
});
