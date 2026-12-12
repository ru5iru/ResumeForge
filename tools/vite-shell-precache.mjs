import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

export const BUILD_ID_TOKEN = '__RF_BUILD_ID__';
export const PRECACHE_URLS_TOKEN = '/* __RF_PRECACHE_URLS__ */ null';

/** Compiler assets are verified and cached by the page (progress, quota handling), not by the worker. */
const EXCLUDED_PREFIXES = ['compiler/busytex/'];
const EXCLUDED_FILES = new Set(['sw.js', '_headers']);

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Lists every emitted app-shell file (hashed JS/CSS, index.html, icons, manifest, worker
 * script) as a relative `./` URL, plus a build id derived from their contents, so the
 * service worker changes whenever any shell file changes.
 */
export function buildShellPrecache(outDir) {
  const root = resolve(outDir);
  const entries = walk(root)
    .map((full) => ({ full, rel: relative(root, full).split(sep).join('/') }))
    .filter(
      ({ rel }) =>
        !EXCLUDED_FILES.has(rel) && !EXCLUDED_PREFIXES.some((prefix) => rel.startsWith(prefix)),
    )
    .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));

  if (entries.length === 0) {
    throw new Error(`No shell files found to precache in ${root}`);
  }

  const hash = createHash('sha256');
  for (const { full, rel } of entries) {
    const fileHash = createHash('sha256').update(readFileSync(full)).digest('hex');
    hash.update(`${rel}:${statSync(full).size}:${fileHash}\n`);
  }

  return {
    buildId: hash.digest('hex').slice(0, 16),
    urls: ['./', ...entries.map(({ rel }) => `./${rel}`)],
  };
}

export function applyShellPrecache(swSource, { buildId, urls }) {
  if (!/^[a-f0-9]{16}$/.test(buildId)) {
    throw new Error('Build id must be 16 lowercase hex characters.');
  }
  if (!swSource.includes(BUILD_ID_TOKEN) || !swSource.includes(PRECACHE_URLS_TOKEN)) {
    throw new Error('sw.js is missing the build id or precache list placeholder.');
  }
  return swSource
    .split(BUILD_ID_TOKEN)
    .join(buildId)
    .split(PRECACHE_URLS_TOKEN)
    .join(JSON.stringify(urls, null, 2));
}

export function shellPrecachePlugin() {
  let outDir = 'dist';
  return {
    name: 'resumeforge-shell-precache',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = join(outDir, 'sw.js');
      const stamped = applyShellPrecache(readFileSync(swPath, 'utf8'), buildShellPrecache(outDir));
      writeFileSync(swPath, stamped);
    },
  };
}
