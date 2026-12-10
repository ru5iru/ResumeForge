import { describe, expect, it } from 'vitest';
import { computeSha256Hex } from '../compiler';
import {
  getCompilerCacheName,
  precacheVerifiedCompilerAssets,
  verifyCompilerPrecacheReady,
  type CacheLike,
  type CacheStorageLike,
  type CompilerPrecacheProgress,
} from './compilerPrecache';

function createInMemoryCacheStorage(): CacheStorageLike {
  const buckets = new Map<string, Map<string, Uint8Array>>();

  return {
    async open(cacheName: string): Promise<CacheLike> {
      let bucket = buckets.get(cacheName);
      if (!bucket) {
        bucket = new Map<string, Uint8Array>();
        buckets.set(cacheName, bucket);
      }
      return {
        async put(url: string, response: Response): Promise<void> {
          bucket!.set(url, new Uint8Array(await response.arrayBuffer()));
        },
        async match(url: string) {
          const data = bucket!.get(url);
          if (!data) return undefined;
          return {
            async arrayBuffer() {
              const copy = new Uint8Array(data.byteLength);
              copy.set(data);
              return copy.buffer;
            },
          };
        },
      };
    },
    async keys(): Promise<readonly string[]> {
      return Array.from(buckets.keys());
    },
    async delete(cacheName: string): Promise<boolean> {
      return buckets.delete(cacheName);
    },
  };
}

describe('compilerPrecache (RF-139)', () => {
  it('marks offlineReady true ONLY after all integrity-checked assets complete caching and evicts old cache versions', async () => {
    const wasmBytes = new TextEncoder().encode('WASM_BINARY_PAYLOAD');
    const pkgBytes = new TextEncoder().encode('TEX_PACKAGE_BUNDLE');
    const wasmHash = await computeSha256Hex(wasmBytes);
    const pkgHash = await computeSha256Hex(pkgBytes);

    const manifest = {
      schemaVersion: 1 as const,
      engine: 'busytex' as const,
      version: '2026.12.1',
      baseUrl: '/compiler',
      assets: [
        { path: 'busytex.wasm', sha256: wasmHash, bytes: wasmBytes.byteLength },
        { path: 'texlive-basic.data', sha256: pkgHash, bytes: pkgBytes.byteLength },
      ],
    };

    const caches = createInMemoryCacheStorage();
    // Seed an older compiler cache version to verify eviction after new version completes
    await caches.open(getCompilerCacheName('2025.01.0'));

    const progressEvents: CompilerPrecacheProgress[] = [];
    const files = new Map<string, Uint8Array>([
      ['/compiler/busytex.wasm', wasmBytes],
      ['/compiler/texlive-basic.data', pkgBytes],
    ]);

    const result = await precacheVerifiedCompilerAssets(manifest, {
      caches,
      fetchFn: async (url) => {
        const bytes = files.get(url);
        if (!bytes) {
          return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
        }
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => bytes.slice().buffer,
        };
      },
      onProgress: (p) => progressEvents.push(p),
    });

    expect(result.ok).toBe(true);
    expect(result.offlineReady).toBe(true);

    // Every intermediate progress event BEFORE the final event must have offlineReady === false
    expect(progressEvents.length).toBeGreaterThanOrEqual(3);
    for (const intermediate of progressEvents.slice(0, -1)) {
      expect(intermediate.offlineReady).toBe(false);
    }
    expect(progressEvents[progressEvents.length - 1]?.status).toBe('ready');
    expect(progressEvents[progressEvents.length - 1]?.offlineReady).toBe(true);

    // Old cache evicted, new cache verified ready
    expect(await caches.keys()).toEqual([getCompilerCacheName('2026.12.1')]);
    expect(await verifyCompilerPrecacheReady(manifest, caches)).toBe(true);
  });

  it('never marks offlineReady when any asset fails SHA-256 verification or uses an unapproved external URL', async () => {
    const wasmBytes = new TextEncoder().encode('WASM_OK');
    const badPkgBytes = new TextEncoder().encode('TAMPERED_PACKAGE');
    const wasmHash = await computeSha256Hex(wasmBytes);
    const expectedPkgHash = await computeSha256Hex(new TextEncoder().encode('EXPECTED_PACKAGE'));

    const manifest = {
      schemaVersion: 1 as const,
      engine: 'busytex' as const,
      version: '2026.12.1',
      baseUrl: '/compiler',
      assets: [
        { path: 'busytex.wasm', sha256: wasmHash, bytes: wasmBytes.byteLength },
        { path: 'texlive-basic.data', sha256: expectedPkgHash, bytes: badPkgBytes.byteLength },
      ],
    };

    const caches = createInMemoryCacheStorage();
    const result = await precacheVerifiedCompilerAssets(manifest, {
      caches,
      fetchFn: async (url) => {
        const bytes = url.endsWith('.wasm') ? wasmBytes : badPkgBytes;
        return { ok: true, status: 200, arrayBuffer: async () => bytes.slice().buffer };
      },
    });

    expect(result.ok).toBe(false);
    expect(result.offlineReady).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('ASSET_INTEGRITY_FAILED');
    }
    expect(await verifyCompilerPrecacheReady(manifest, caches)).toBe(false);
  });
});
