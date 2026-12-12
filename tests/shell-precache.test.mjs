import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  applyShellPrecache,
  buildShellPrecache,
  BUILD_ID_TOKEN,
  PRECACHE_URLS_TOKEN,
} from '../tools/vite-shell-precache.mjs';

function makeDist(files) {
  const dir = mkdtempSync(join(tmpdir(), 'rf204-dist-'));
  for (const [rel, body] of Object.entries(files)) {
    const full = join(dir, rel);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, body);
  }
  return dir;
}

const BASE_FILES = {
  'index.html': '<html></html>',
  'assets/index-abc123.js': 'console.log(1)',
  'compiler/worker.js': 'worker',
  'compiler/busytex/busytex.wasm': 'HUGE',
  'sw.js': 'self',
  _headers: '/*',
};

test('shell precache lists hashed build output and the worker script, never the 120 MB compiler assets or itself', () => {
  const dir = makeDist(BASE_FILES);
  try {
    const { urls, buildId } = buildShellPrecache(dir);
    assert.deepEqual(urls, [
      './',
      './assets/index-abc123.js',
      './compiler/worker.js',
      './index.html',
    ]);
    assert.match(buildId, /^[a-f0-9]{16}$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build id is stable for identical output and changes when any shell file changes', () => {
  const a = makeDist(BASE_FILES);
  const b = makeDist(BASE_FILES);
  const c = makeDist({ ...BASE_FILES, 'assets/index-abc123.js': 'console.log(2)' });
  try {
    assert.equal(buildShellPrecache(a).buildId, buildShellPrecache(b).buildId);
    assert.notEqual(buildShellPrecache(a).buildId, buildShellPrecache(c).buildId);
  } finally {
    for (const dir of [a, b, c]) rmSync(dir, { recursive: true, force: true });
  }
});

test('an empty output directory is an error, not an empty precache', () => {
  const dir = makeDist({ 'sw.js': 'self' });
  try {
    assert.throws(() => buildShellPrecache(dir), /No shell files/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('applyShellPrecache stamps the worker and rejects a worker without placeholders', () => {
  const sw = `const BUILD_ID = '${BUILD_ID_TOKEN}';\nconst URLS = ${PRECACHE_URLS_TOKEN};`;
  const stamped = applyShellPrecache(sw, {
    buildId: 'abcdef0123456789',
    urls: ['./', './index.html'],
  });
  assert.match(stamped, /BUILD_ID = 'abcdef0123456789'/);
  assert.match(stamped, /"\.\/index\.html"/);
  assert.equal(stamped.includes('__RF_'), false);

  assert.throws(
    () => applyShellPrecache('self', { buildId: 'abcdef0123456789', urls: [] }),
    /placeholder/,
  );
  assert.throws(() => applyShellPrecache(sw, { buildId: 'not-hex', urls: [] }), /16 lowercase hex/);
});

test('public/sw.js carries both placeholders, versions its cache by build id and claims clients', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.equal(sw.split(BUILD_ID_TOKEN).length - 1, 1);
  assert.equal(sw.split(PRECACHE_URLS_TOKEN).length - 1, 1);
  assert.match(sw, /\$\{SHELL_CACHE_PREFIX\}\$\{BUILD_ID\}/);
  assert.match(sw, /self\.clients\.claim\(\)/);
  assert.equal(/https?:\/\//i.test(sw), false);
});
