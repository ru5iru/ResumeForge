import { isBrowserStorageAvailable } from '../storage/storageAvailability';
import { COMPILER_CACHE_NAME_PREFIX, type CompilerPrecacheStatus } from './compilerPrecache';

export const SHELL_CACHE_NAME_PREFIX = 'resumeforge-shell-';

export interface ProbeCacheLike {
  keys(): Promise<readonly unknown[]>;
}

export interface ProbeCacheStorageLike {
  keys(): Promise<readonly string[]>;
  open(cacheName: string): Promise<ProbeCacheLike>;
}

export interface ProbeServiceWorkerLike {
  readonly controller: unknown | null;
}

export interface OfflineReadinessProbeEnv {
  readonly isOnline?: boolean | undefined;
  readonly serviceWorker?: ProbeServiceWorkerLike | undefined;
  readonly caches?: ProbeCacheStorageLike | undefined;
  readonly storageAvailable?: boolean | undefined;
}

export interface ProbedOfflineReadiness {
  readonly isOnline: boolean;
  readonly serviceWorkerActive: boolean;
  readonly shellCached: boolean;
  readonly compilerCached: boolean;
  readonly precacheStatus: CompilerPrecacheStatus;
  readonly completedAssets: number;
  readonly totalAssets: number;
  readonly offlineReady: boolean;
}

async function hasNonEmptyPrefixedCache(
  cachesApi: ProbeCacheStorageLike,
  cacheKeys: readonly string[],
  prefix: string,
): Promise<{ readonly matched: boolean; readonly entryCount: number }> {
  const matchingKeys = cacheKeys.filter((key) => key.startsWith(prefix));
  let totalEntries = 0;

  for (const key of matchingKeys) {
    try {
      const cache = await cachesApi.open(key);
      const entries = await cache.keys();
      totalEntries += entries.length;
    } catch {
      // Treat unreadable cache buckets as unavailable rather than claiming readiness.
    }
  }

  return {
    matched: totalEntries > 0,
    entryCount: totalEntries,
  };
}

/**
 * Probes actual browser Service Worker control and Cache Storage contents for
 * both the app-shell precache (`resumeforge-shell-*`) and verified compiler
 * asset cache (`resumeforge-compiler-*`).
 *
 * `offlineReady` is `true` ONLY when an active Service Worker controls the
 * page AND both the shell cache and compiler asset cache contain entries.
 */
export async function probeOfflineReadiness(
  env?: OfflineReadinessProbeEnv,
): Promise<ProbedOfflineReadiness> {
  const isOnline =
    env?.isOnline !== undefined
      ? env.isOnline
      : typeof navigator !== 'undefined'
        ? navigator.onLine
        : true;

  const serviceWorker =
    env && 'serviceWorker' in env
      ? env.serviceWorker
      : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : undefined;

  const cachesApi =
    env && 'caches' in env
      ? env.caches
      : typeof globalThis !== 'undefined' && 'caches' in globalThis
        ? globalThis.caches
        : undefined;

  const serviceWorkerActive = Boolean(serviceWorker?.controller);

  let shellCached = false;
  let compilerCached = false;
  let compilerEntryCount = 0;

  if (cachesApi) {
    try {
      const keys = await cachesApi.keys();
      const shell = await hasNonEmptyPrefixedCache(cachesApi, keys, SHELL_CACHE_NAME_PREFIX);
      const compiler = await hasNonEmptyPrefixedCache(cachesApi, keys, COMPILER_CACHE_NAME_PREFIX);
      shellCached = shell.matched;
      compilerCached = compiler.matched;
      compilerEntryCount = compiler.entryCount;
    } catch {
      shellCached = false;
      compilerCached = false;
      compilerEntryCount = 0;
    }
  }

  const storageAvailable =
    env?.storageAvailable !== undefined ? env.storageAvailable : isBrowserStorageAvailable();
  const offlineReady = storageAvailable && serviceWorkerActive && shellCached && compilerCached;

  return {
    isOnline,
    serviceWorkerActive,
    shellCached,
    compilerCached,
    precacheStatus: offlineReady ? 'ready' : 'idle',
    completedAssets: compilerEntryCount,
    totalAssets: compilerEntryCount,
    offlineReady,
  };
}
