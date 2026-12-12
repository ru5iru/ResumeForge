import { afterEach, describe, expect, it } from 'vitest';
import { computeSha256Hex } from '../compiler';
import type { CompilerPrecacheProgress, CacheStorageLike } from './compilerPrecache';
import { contentTypeForAsset } from './compilerPrecache';
import { runOfflineSetup, toCompilerAssetManifest } from './offlineSetup';
import {
  getOfflineSetupProgress,
  resetOfflineSetupStore,
  startOfflineSetup,
} from './offlineSetupStore';

const BASE = 'https://example.invalid/ResumeForge/';

async function makeAsset(path: string, body: string) {
  const bytes = new TextEncoder().encode(body);
  return {
    path,
    bytes,
    entry: { path, bytes: bytes.byteLength, sha256: await computeSha256Hex(bytes) },
  };
}

function makeCaches(options: { failPut?: Error } = {}) {
  const buckets = new Map<string, Map<string, Response>>();
  const storage: CacheStorageLike = {
    keys: async () => [...buckets.keys()],
    delete: async (name) => buckets.delete(name),
    open: async (name) => {
      if (!buckets.has(name)) buckets.set(name, new Map());
      const bucket = buckets.get(name)!;
      return {
        put: async (url, response) => {
          if (options.failPut) throw options.failPut;
          bucket.set(url, response);
        },
        match: async (url) => bucket.get(url)?.clone(),
      };
    },
  };
  return { storage, buckets };
}

async function setup(overrides: { tamper?: boolean; manifestStatus?: number } = {}) {
  const assets = [
    await makeAsset('busytex.js', 'js-body'),
    await makeAsset('busytex.wasm', 'wasm-body'),
  ];
  const manifest = {
    schemaVersion: 1,
    engine: 'busytex',
    version: 'v-test',
    texDistribution: 'TeX Live (extra descriptive field)',
    assets: assets.map((a) => a.entry),
  };
  const fetched: string[] = [];
  const fetchFn = async (url: string) => {
    fetched.push(url);
    if (url.endsWith('/manifest.json')) {
      const body = new TextEncoder().encode(JSON.stringify(manifest));
      return {
        ok: (overrides.manifestStatus ?? 200) === 200,
        status: overrides.manifestStatus ?? 200,
        arrayBuffer: async () =>
          body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
      };
    }
    const asset = assets.find((a) => url.endsWith(`/${a.path}`));
    if (!asset) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    const bytes = overrides.tamper
      ? new TextEncoder().encode('X'.repeat(asset.bytes.byteLength))
      : asset.bytes;
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
  };
  return { assets, fetched, fetchFn };
}

describe('runOfflineSetup (RF-204)', () => {
  it('maps the staged manifest to the strict schema without trusting extra fields', () => {
    const mapped = toCompilerAssetManifest({
      schemaVersion: 1,
      engine: 'busytex',
      version: 'v',
      texDistribution: 'ignored',
      assets: [],
    }) as Record<string, unknown>;
    expect(mapped.baseUrl).toBe('./compiler/busytex');
    expect(mapped).not.toHaveProperty('texDistribution');
    expect(toCompilerAssetManifest(null)).toBeNull();
  });

  it('downloads, verifies, caches with correct MIME types, and reports monotonic progress ending ready', async () => {
    const { fetchFn } = await setup();
    const { storage, buckets } = makeCaches();
    const progress: CompilerPrecacheProgress[] = [];

    const result = await runOfflineSetup({
      fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: (p) => progress.push(p),
    });

    expect(result).toEqual({ ok: true, alreadyCached: false });
    const bucket = buckets.get('resumeforge-compiler-v-test')!;
    expect([...bucket.keys()].sort()).toEqual([
      './compiler/busytex/busytex.js',
      './compiler/busytex/busytex.wasm',
      './compiler/busytex/manifest.json',
    ]);
    expect(bucket.get('./compiler/busytex/busytex.wasm')!.headers.get('Content-Type')).toBe(
      'application/wasm',
    );
    expect(bucket.get('./compiler/busytex/busytex.js')!.headers.get('Content-Type')).toMatch(
      /^text\/javascript/,
    );

    const counts = progress.filter((p) => p.status === 'caching').map((p) => p.completedAssets);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(progress.filter((p) => p.offlineReady)).toHaveLength(1);
    expect(progress.at(-1)).toMatchObject({
      status: 'ready',
      offlineReady: true,
      completedAssets: 2,
      totalAssets: 2,
    });
  });

  it('skips the download when every asset is already cached', async () => {
    const first = await setup();
    const { storage } = makeCaches();
    await runOfflineSetup({
      fetchFn: first.fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });

    const second = await setup();
    const result = await runOfflineSetup({
      fetchFn: second.fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });
    expect(result).toEqual({ ok: true, alreadyCached: true });
    expect(second.fetched).toEqual([`${BASE}compiler/busytex/manifest.json`]);
  });

  it('never reports ready and caches nothing when an asset fails SHA-256 verification', async () => {
    const { fetchFn } = await setup({ tamper: true });
    const { storage, buckets } = makeCaches();
    const progress: CompilerPrecacheProgress[] = [];

    const result = await runOfflineSetup({
      fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: (p) => progress.push(p),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('ASSET_INTEGRITY_FAILED');
    expect(buckets.size).toBe(0);
    expect(progress.some((p) => p.offlineReady)).toBe(false);
    expect(progress.at(-1)?.status).toBe('failed');
    expect(progress.at(-1)?.errorMessage).toBeTruthy();
  });

  it('names an unavailable manifest, whether HTTP error or network failure', async () => {
    const { storage } = makeCaches();
    const http = await runOfflineSetup({
      fetchFn: (await setup({ manifestStatus: 503 })).fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });
    expect(http).toMatchObject({ ok: false, code: 'MANIFEST_UNAVAILABLE' });
    if (!http.ok) expect(http.message).toContain('503');

    const offline = await runOfflineSetup({
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });
    expect(offline).toMatchObject({ ok: false, code: 'MANIFEST_UNAVAILABLE' });
  });

  it('stays ready on an offline restart by confirming the cached assets against the stored manifest', async () => {
    const online = await setup();
    const { storage } = makeCaches();
    await runOfflineSetup({
      fetchFn: online.fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });

    const progress: CompilerPrecacheProgress[] = [];
    const offline = await runOfflineSetup({
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
      caches: storage,
      baseUri: BASE,
      onProgress: (p) => progress.push(p),
    });
    expect(offline).toEqual({ ok: true, alreadyCached: true });
    expect(progress.at(-1)).toMatchObject({ status: 'ready', offlineReady: true });
  });

  it('rejects an invalid manifest', async () => {
    const { storage } = makeCaches();
    const body = new TextEncoder().encode(JSON.stringify({ schemaVersion: 2 }));
    const result = await runOfflineSetup({
      fetchFn: async () => ({
        ok: true,
        status: 200,
        arrayBuffer: async () => body.buffer.slice(0),
      }),
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });
    expect(result).toMatchObject({ ok: false, code: 'INVALID_MANIFEST' });
  });

  it('refuses up front when the storage estimate is smaller than the download', async () => {
    const { fetchFn, fetched } = await setup();
    const { storage } = makeCaches();
    const result = await runOfflineSetup({
      fetchFn,
      caches: storage,
      baseUri: BASE,
      estimateStorage: async () => ({ quota: 1000, usage: 990 }),
      onProgress: () => undefined,
    });
    expect(result).toMatchObject({ ok: false, code: 'INSUFFICIENT_STORAGE' });
    expect(fetched).toHaveLength(1); // only the manifest, no asset was downloaded
  });

  it('reports a clear quota failure and removes the partial cache when a write is rejected', async () => {
    const { fetchFn } = await setup();
    const quota = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    const { storage, buckets } = makeCaches({ failPut: quota });
    const result = await runOfflineSetup({
      fetchFn,
      caches: storage,
      baseUri: BASE,
      onProgress: () => undefined,
    });
    expect(result).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });
    if (!result.ok) expect(result.message).toMatch(/Not enough browser storage/);
    expect(buckets.size).toBe(0);
  });
});

describe('offline setup store (RF-204)', () => {
  afterEach(() => resetOfflineSetupStore());

  it('shares one in-flight run between concurrent callers and allows a retry after failure', async () => {
    const failing = await setup({ manifestStatus: 500 });
    const { storage } = makeCaches();
    const deps = { caches: storage, baseUri: BASE };

    const [a, b] = await Promise.all([
      startOfflineSetup({ ...deps, fetchFn: failing.fetchFn }),
      startOfflineSetup({ ...deps, fetchFn: failing.fetchFn }),
    ]);
    expect(a).toBe(b);
    expect(failing.fetched).toHaveLength(1);
    expect(a.ok).toBe(false);

    const working = await setup();
    const retried = await startOfflineSetup({ ...deps, fetchFn: working.fetchFn });
    expect(retried.ok).toBe(true);
  });

  it('starts with no progress', () => {
    expect(getOfflineSetupProgress()).toBeNull();
  });
});

describe('contentTypeForAsset (RF-204)', () => {
  it.each([
    ['busytex.wasm', 'application/wasm'],
    ['worker.js', 'text/javascript; charset=utf-8'],
    ['manifest.json', 'application/json'],
    ['texlive-basic.data', 'application/octet-stream'],
    ['noextension', 'application/octet-stream'],
  ])('%s -> %s', (path, expected) => {
    expect(contentTypeForAsset(path)).toBe(expected);
  });
});
