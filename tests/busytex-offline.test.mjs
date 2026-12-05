import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function validateOfflineSw(swJs) {
  for (const requiredAsset of [
    './worker.js',
    './busytex_pipeline.js',
    './busytex.js',
    './busytex.wasm',
    './texlive-basic.js',
    './texlive-basic.data',
  ]) {
    assert(swJs.includes(requiredAsset), `offline-sw.js must pre-cache ${requiredAsset}`);
  }
  assert(
    swJs.includes("event.request.method !== 'GET'"),
    'offline-sw.js must ignore non-GET requests (never cache uploads/POSTs)',
  );
  assert(
    swJs.includes('url.origin !== self.location.origin'),
    'offline-sw.js must refuse cross-origin requests',
  );
  assert(!/https?:\/\//i.test(swJs), 'offline-sw.js must not reference external HTTP/HTTPS URLs');
}

test('offline-sw.js pre-caches BusyTeX assets and enforces same-origin GET-only policy', () => {
  const swJs = read('experiments/compiler/busytex/spike/offline-sw.js');
  assert.doesNotThrow(() => validateOfflineSw(swJs));
});

test('offline-sw validator rejects missing origin check, POST caching, and external CDN URLs', () => {
  const swJs = read('experiments/compiler/busytex/spike/offline-sw.js');

  assert.throws(
    () => validateOfflineSw(swJs.replace('url.origin !== self.location.origin', 'false')),
    /cross-origin/,
  );

  assert.throws(
    () => validateOfflineSw(swJs.replace("event.request.method !== 'GET'", 'false')),
    /non-GET/,
  );

  assert.throws(
    () => validateOfflineSw(`${swJs}\n// https://cdn.example.invalid/busytex.wasm`),
    /external HTTP\/HTTPS/,
  );
});
