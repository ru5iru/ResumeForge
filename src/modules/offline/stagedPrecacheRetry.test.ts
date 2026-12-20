import { describe, expect, it } from 'vitest';
import { computeSha256Hex } from '../compiler';
import {
  COMPILER_CACHE_NAME_PREFIX,
  COMPILER_STAGING_CACHE_PREFIX,
  precacheVerifiedCompilerAssets,
  type CacheStorageLike,
  type CompilerPrecacheProgress,
} from './compilerPrecache';
import { evaluateOfflineReadinessView } from '../../components/offline/offlineReadinessModel';

function makeInMemoryCaches() {
  const buckets = new Map<string, Map<string, Response>>();
  const storage: CacheStorageLike = {
    keys: async () => [...buckets.keys()],
    delete: async (name) => buckets.delete(name),
    open: async (name) => {
      if (!buckets.has(name)) buckets.set(name, new Map());
      const bucket = buckets.get(name)!;
      return {
        put: async (url, response) => {
          bucket.set(url, response);
        },
        match: async (url) => bucket.get(url)?.clone(),
      };
    },
  };
  return { storage, buckets };
}

describe('RF-294: staged compiler precache, byte progress, and retry of missing files', () => {
  it('keeps verified files in staging on mid-download failure, never half-promotes live cache, and fetches only missing files on retry', async () => {
    const bodyA = new TextEncoder().encode('asset-alpha-payload-bytes');
    const bodyB = new TextEncoder().encode('asset-beta-payload-bytes-longer');
    const bodyC = new TextEncoder().encode('asset-gamma-payload-bytes');
    const shaA = await computeSha256Hex(bodyA);
    const shaB = await computeSha256Hex(bodyB);
    const shaC = await computeSha256Hex(bodyC);

    const manifest = {
      schemaVersion: 1 as const,
      engine: 'busytex' as const,
      version: 'rf294-v1',
      baseUrl: '/compiler/busytex',
      assets: [
        { path: 'alpha.js', bytes: bodyA.byteLength, sha256: shaA },
        { path: 'beta.wasm', bytes: bodyB.byteLength, sha256: shaB },
        { path: 'gamma.txt', bytes: bodyC.byteLength, sha256: shaC },
      ],
    };

    const { storage, buckets } = makeInMemoryCaches();
    const fetchedFirst: string[] = [];
    const progressFirst: CompilerPrecacheProgress[] = [];

    // Attempt 1: alpha.js succeeds, beta.wasm fails with HTTP 503
    const first = await precacheVerifiedCompilerAssets(manifest, {
      caches: storage,
      onProgress: (p) => progressFirst.push(p),
      fetchFn: async (url) => {
        fetchedFirst.push(url);
        if (url.endsWith('/alpha.js')) {
          return {
            ok: true,
            status: 200,
            arrayBuffer: async () =>
              bodyA.buffer.slice(bodyA.byteOffset, bodyA.byteOffset + bodyA.byteLength),
          };
        }
        return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) };
      },
    });

    expect(first.ok).toBe(false);
    expect(fetchedFirst).toEqual(['/compiler/busytex/alpha.js', '/compiler/busytex/beta.wasm']);
    // Live cache MUST NOT exist (never half-promoted); staging cache holds alpha.js
    const keysAfterFailure = [...buckets.keys()];
    expect(keysAfterFailure.some((k) => k.startsWith(COMPILER_CACHE_NAME_PREFIX))).toBe(false);
    expect(keysAfterFailure.some((k) => k.startsWith(COMPILER_STAGING_CACHE_PREFIX))).toBe(true);
    expect(progressFirst.some((p) => (p.downloadedBytes ?? 0) === bodyA.byteLength)).toBe(true);

    // Attempt 2 (retry): only beta.wasm and gamma.txt are fetched; alpha.js is reused from staging
    const fetchedRetry: string[] = [];
    const progressRetry: CompilerPrecacheProgress[] = [];
    const retry = await precacheVerifiedCompilerAssets(manifest, {
      caches: storage,
      onProgress: (p) => progressRetry.push(p),
      fetchFn: async (url) => {
        fetchedRetry.push(url);
        const bytes = url.endsWith('/beta.wasm') ? bodyB : bodyC;
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () =>
            bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        };
      },
    });

    expect(retry.ok).toBe(true);
    expect(fetchedRetry).toEqual(['/compiler/busytex/beta.wasm', '/compiler/busytex/gamma.txt']);
    // Staging cache cleaned up; live cache holds all 3 assets
    const keysAfterSuccess = [...buckets.keys()];
    expect(keysAfterSuccess.some((k) => k.startsWith(COMPILER_STAGING_CACHE_PREFIX))).toBe(false);
    expect(keysAfterSuccess).toEqual(['resumeforge-compiler-rf294-v1']);
    expect(buckets.get('resumeforge-compiler-rf294-v1')?.size).toBe(3);

    const finalProgress = progressRetry.at(-1);
    expect(finalProgress?.status).toBe('ready');
    expect(finalProgress?.downloadedBytes).toBe(
      bodyA.byteLength + bodyB.byteLength + bodyC.byteLength,
    );
    expect(finalProgress?.totalBytes).toBe(bodyA.byteLength + bodyB.byteLength + bodyC.byteLength);
  });

  it('formats byte progress in OfflineReadinessView while caching', () => {
    const view = evaluateOfflineReadinessView({
      isOnline: true,
      precacheStatus: 'caching',
      completedAssets: 2,
      totalAssets: 6,
      downloadedBytes: 33 * 1024 * 1024,
      totalBytes: 122 * 1024 * 1024,
      offlineReady: false,
    });
    expect(view.headline).toContain('2/6');
    expect(view.headline).toContain('33.0 / 122.0 MB');
  });
});
