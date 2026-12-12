import { describe, expect, it } from 'vitest';
import { probeOfflineReadiness, type ProbeCacheStorageLike } from './offlineReadinessProbe';

function createMockCaches(
  entriesByBucket: Record<string, readonly string[]>,
): ProbeCacheStorageLike {
  return {
    async keys() {
      return Object.keys(entriesByBucket);
    },
    async open(cacheName: string) {
      const entries = entriesByBucket[cacheName] ?? [];
      return {
        async keys() {
          return entries;
        },
      };
    },
  };
}

describe('probeOfflineReadiness (RF-187)', () => {
  it('reports not offline-ready when no service worker or caches are present', async () => {
    const snapshot = await probeOfflineReadiness({
      isOnline: true,
      serviceWorker: { controller: null },
      caches: createMockCaches({}),
    });

    expect(snapshot.isOnline).toBe(true);
    expect(snapshot.serviceWorkerActive).toBe(false);
    expect(snapshot.shellCached).toBe(false);
    expect(snapshot.compilerCached).toBe(false);
    expect(snapshot.offlineReady).toBe(false);
    expect(snapshot.precacheStatus).toBe('idle');
  });

  it('reports not offline-ready when service worker is active and shell is cached, but compiler assets are missing', async () => {
    const snapshot = await probeOfflineReadiness({
      isOnline: true,
      serviceWorker: { controller: { state: 'activated' } },
      caches: createMockCaches({
        'resumeforge-shell-v1': ['./', './index.html'],
      }),
    });

    expect(snapshot.serviceWorkerActive).toBe(true);
    expect(snapshot.shellCached).toBe(true);
    expect(snapshot.compilerCached).toBe(false);
    expect(snapshot.offlineReady).toBe(false);
    expect(snapshot.precacheStatus).toBe('idle');
  });

  it('reports not offline-ready when caches exist but no service worker controls the page', async () => {
    const snapshot = await probeOfflineReadiness({
      isOnline: false,
      serviceWorker: { controller: null },
      caches: createMockCaches({
        'resumeforge-shell-v1': ['./index.html'],
        'resumeforge-compiler-v1': ['/compiler/busytex.wasm'],
      }),
    });

    expect(snapshot.isOnline).toBe(false);
    expect(snapshot.serviceWorkerActive).toBe(false);
    expect(snapshot.shellCached).toBe(true);
    expect(snapshot.compilerCached).toBe(true);
    expect(snapshot.offlineReady).toBe(false);
  });

  it('reports offline-ready only when service worker controller, shell cache, and compiler cache are all present', async () => {
    const snapshot = await probeOfflineReadiness({
      isOnline: true,
      serviceWorker: { controller: { state: 'activated' } },
      caches: createMockCaches({
        'resumeforge-shell-v1': ['./', './index.html'],
        'resumeforge-compiler-v1': ['/compiler/busytex.wasm', '/compiler/texmf.data'],
      }),
    });

    expect(snapshot.serviceWorkerActive).toBe(true);
    expect(snapshot.shellCached).toBe(true);
    expect(snapshot.compilerCached).toBe(true);
    expect(snapshot.completedAssets).toBe(2);
    expect(snapshot.totalAssets).toBe(2);
    expect(snapshot.offlineReady).toBe(true);
    expect(snapshot.precacheStatus).toBe('ready');
  });

  it('fails closed to not offline-ready when Cache Storage throws', async () => {
    const snapshot = await probeOfflineReadiness({
      isOnline: false,
      serviceWorker: { controller: { state: 'activated' } },
      caches: {
        async keys() {
          throw new Error('SecurityError');
        },
        async open() {
          throw new Error('SecurityError');
        },
      },
    });

    expect(snapshot.isOnline).toBe(false);
    expect(snapshot.offlineReady).toBe(false);
    expect(snapshot.precacheStatus).toBe('idle');
  });
});
