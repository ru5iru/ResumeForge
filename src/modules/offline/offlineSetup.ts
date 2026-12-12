import { compilerAssetManifestSchema, type AssetFetchLike } from '../compiler';
import {
  COMPILER_CACHE_NAME_PREFIX,
  getCompilerCacheName,
  precacheVerifiedCompilerAssets,
  resolveManifestAssetUrl,
  type CacheStorageLike,
  type CompilerPrecacheProgress,
} from './compilerPrecache';

export const COMPILER_ASSET_BASE = './compiler/busytex';
export const COMPILER_MANIFEST_PATH = `${COMPILER_ASSET_BASE}/manifest.json`;

export type OfflineSetupFailureCode =
  | 'MANIFEST_UNAVAILABLE'
  | 'INVALID_MANIFEST'
  | 'INSUFFICIENT_STORAGE'
  | 'ASSET_INTEGRITY_FAILED'
  | 'CACHE_WRITE_FAILED'
  | 'QUOTA_EXCEEDED';

export type OfflineSetupResult =
  | { readonly ok: true; readonly alreadyCached: boolean }
  | {
      readonly ok: false;
      readonly code: OfflineSetupFailureCode;
      readonly message: string;
    };

export interface StorageEstimateLike {
  readonly quota?: number | undefined;
  readonly usage?: number | undefined;
}

export interface OfflineSetupDeps {
  readonly fetchFn: AssetFetchLike;
  readonly caches: CacheStorageLike;
  /** Document base URI, so setup works under `/` and under `/ResumeForge/`. */
  readonly baseUri: string;
  readonly estimateStorage?: (() => Promise<StorageEstimateLike>) | undefined;
  readonly onProgress: (progress: CompilerPrecacheProgress) => void;
}

const MANIFEST_CACHE_KEY = `${COMPILER_MANIFEST_PATH}`;

/** Reads the manifest stored with the newest verified compiler cache, if any. */
async function readCachedManifest(caches: CacheStorageLike): Promise<unknown | undefined> {
  try {
    const names = (await caches.keys()).filter((name) =>
      name.startsWith(COMPILER_CACHE_NAME_PREFIX),
    );
    for (const name of names) {
      const cached = await (await caches.open(name)).match(MANIFEST_CACHE_KEY);
      if (cached) {
        return JSON.parse(new TextDecoder().decode(await cached.arrayBuffer()));
      }
    }
  } catch {
    // Unreadable cache: treated as no cached manifest.
  }
  return undefined;
}

function formatMegabytes(bytes: number): string {
  return `${Math.ceil(bytes / (1024 * 1024))} MB`;
}

/**
 * The staged BusyTeX manifest (RF-198) carries extra descriptive fields and no
 * `baseUrl`; map it to the strict asset-manifest schema used for verification.
 */
export function toCompilerAssetManifest(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) {
    return raw;
  }
  const source = raw as Record<string, unknown>;
  return {
    schemaVersion: source.schemaVersion,
    engine: source.engine,
    version: source.version,
    baseUrl: COMPILER_ASSET_BASE,
    assets: source.assets,
  };
}

/**
 * Fetches the pinned compiler manifest, then downloads, SHA-256-verifies and
 * caches every compiler asset. Readiness is only ever reported after every asset
 * is verified and stored; failures (offline, tampered asset, quota) are named.
 */
export async function runOfflineSetup(deps: OfflineSetupDeps): Promise<OfflineSetupResult> {
  const fail = (
    code: OfflineSetupFailureCode,
    message: string,
    totalAssets = 0,
  ): OfflineSetupResult => {
    deps.onProgress({
      status: 'failed',
      completedAssets: 0,
      totalAssets,
      offlineReady: false,
      errorMessage: message,
    });
    return { ok: false, code, message };
  };

  let rawManifest: unknown;
  let networkProblem: string | null = null;
  try {
    const response = await deps.fetchFn(new URL(COMPILER_MANIFEST_PATH, deps.baseUri).href);
    if (response.ok) {
      rawManifest = JSON.parse(new TextDecoder().decode(await response.arrayBuffer()));
    } else {
      networkProblem = `The compiler manifest could not be loaded (HTTP ${response.status}). Check your connection and retry offline setup.`;
    }
  } catch {
    networkProblem =
      'The compiler manifest could not be loaded. Check your connection and retry offline setup.';
  }

  if (networkProblem !== null) {
    // Offline or server down: a previously verified setup must keep working.
    const cached = await readCachedManifest(deps.caches);
    if (cached === undefined) {
      return fail('MANIFEST_UNAVAILABLE', networkProblem);
    }
    rawManifest = cached;
  }

  const parsed = compilerAssetManifestSchema.safeParse(toCompilerAssetManifest(rawManifest));
  if (!parsed.success) {
    return fail('INVALID_MANIFEST', 'The compiler asset manifest failed validation.');
  }
  const manifest = parsed.data;
  const totalAssets = manifest.assets.length;

  // Already complete: every asset is present under the versioned cache (writes are all-or-nothing).
  try {
    const cacheName = getCompilerCacheName(manifest.version);
    if ((await deps.caches.keys()).includes(cacheName)) {
      const cache = await deps.caches.open(cacheName);
      let present = 0;
      for (const entry of manifest.assets) {
        if (await cache.match(resolveManifestAssetUrl(manifest.baseUrl, entry.path))) {
          present += 1;
        }
      }
      if (present === totalAssets) {
        deps.onProgress({
          status: 'ready',
          completedAssets: totalAssets,
          totalAssets,
          offlineReady: true,
        });
        return { ok: true, alreadyCached: true };
      }
    }
  } catch {
    // Unreadable cache: fall through to a full verified download.
  }

  // Refuse early rather than downloading ~120 MB that cannot be stored.
  const requiredBytes = manifest.assets.reduce((sum, asset) => sum + asset.bytes, 0);
  if (deps.estimateStorage) {
    try {
      const { quota, usage } = await deps.estimateStorage();
      if (typeof quota === 'number' && quota - (usage ?? 0) < requiredBytes) {
        return fail(
          'INSUFFICIENT_STORAGE',
          `Not enough browser storage for offline setup: it needs about ${formatMegabytes(requiredBytes)} but only about ${formatMegabytes(Math.max(0, quota - (usage ?? 0)))} is available. Free up space and retry.`,
          totalAssets,
        );
      }
    } catch {
      // Estimate unavailable: attempt setup and rely on write-time quota errors.
    }
  }

  // Progress never moves backwards: downloads finish before cache writes begin.
  let highWater = 0;
  const report = (progress: CompilerPrecacheProgress) => {
    if (progress.status === 'caching') {
      highWater = Math.max(highWater, progress.completedAssets);
      deps.onProgress({ ...progress, completedAssets: highWater });
      return;
    }
    deps.onProgress(progress);
  };

  const countedFetch: AssetFetchLike = async (url, init) => {
    const response = await deps.fetchFn(url, init);
    if (response.ok) {
      highWater = Math.min(totalAssets - 1, highWater + 1);
      deps.onProgress({
        status: 'caching',
        completedAssets: highWater,
        totalAssets,
        offlineReady: false,
      });
    }
    return response;
  };

  const result = await precacheVerifiedCompilerAssets(manifest, {
    fetchFn: countedFetch,
    caches: deps.caches,
    onProgress: report,
  });

  if (result.ok) {
    // Keep the verified manifest next to the assets so a later offline start can confirm readiness.
    try {
      const cache = await deps.caches.open(result.cacheName);
      await cache.put(
        MANIFEST_CACHE_KEY,
        new Response(JSON.stringify(rawManifest), {
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    } catch {
      // Not fatal: readiness was already verified; only the offline re-check loses its manifest.
    }
    return { ok: true, alreadyCached: false };
  }
  return { ok: false, code: result.code, message: result.message };
}
