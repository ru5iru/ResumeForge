import {
  compilerAssetManifestSchema,
  computeSha256Hex,
  loadVerifiedCompilerAssets,
  type AssetFetchLike,
  type CompilerAssetManifest,
} from '../compiler';

export const COMPILER_CACHE_NAME_PREFIX = 'resumeforge-compiler-';

export type CompilerPrecacheStatus = 'idle' | 'caching' | 'ready' | 'failed';

export interface CompilerPrecacheProgress {
  readonly status: CompilerPrecacheStatus;
  readonly completedAssets: number;
  readonly totalAssets: number;
  readonly offlineReady: boolean;
  readonly errorMessage?: string | undefined;
}

export interface CacheResponseLike {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface CacheLike {
  put(url: string, response: Response): Promise<void>;
  match(url: string): Promise<CacheResponseLike | undefined>;
}

export interface CacheStorageLike {
  open(cacheName: string): Promise<CacheLike>;
  keys(): Promise<readonly string[]>;
  delete(cacheName: string): Promise<boolean>;
}

export interface CompilerPrecacheDeps {
  readonly fetchFn: AssetFetchLike;
  readonly caches: CacheStorageLike;
  readonly onProgress?: (progress: CompilerPrecacheProgress) => void;
}

export type CompilerPrecacheResult =
  | {
      readonly ok: true;
      readonly offlineReady: true;
      readonly cacheName: string;
      readonly cachedAssets: number;
      readonly manifest: CompilerAssetManifest;
    }
  | {
      readonly ok: false;
      readonly offlineReady: false;
      readonly code:
        'INVALID_MANIFEST' | 'ASSET_INTEGRITY_FAILED' | 'CACHE_WRITE_FAILED' | 'QUOTA_EXCEEDED';
      readonly message: string;
    };

export function getCompilerCacheName(manifestVersion: string): string {
  return `${COMPILER_CACHE_NAME_PREFIX}${manifestVersion}`;
}

export function resolveManifestAssetUrl(baseUrl: string, assetPath: string): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  return `${cleanBase}/${assetPath}`;
}

const ASSET_CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Cached responses must carry the MIME type the browser enforces: `importScripts`
 * rejects scripts served as `application/octet-stream`, and streaming WebAssembly
 * compilation requires `application/wasm`.
 */
export function contentTypeForAsset(assetPath: string): string {
  const dot = assetPath.lastIndexOf('.');
  const extension = dot === -1 ? '' : assetPath.slice(dot).toLowerCase();
  return ASSET_CONTENT_TYPES[extension] ?? 'application/octet-stream';
}

function isQuotaError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'QuotaExceededError'
  );
}

/**
 * Fetches, SHA-256-verifies, and caches all approved local compiler assets and
 * TeX package bundles into a versioned Cache Storage bucket.
 *
 * `offlineReady` becomes `true` ONLY after EVERY asset in the manifest has
 * passed SHA-256 integrity verification and been written to Cache Storage.
 */
export async function precacheVerifiedCompilerAssets(
  manifestInput: unknown,
  deps: CompilerPrecacheDeps,
): Promise<CompilerPrecacheResult> {
  const parsed = compilerAssetManifestSchema.safeParse(manifestInput);
  if (!parsed.success) {
    const message = 'Compiler asset manifest failed schema validation.';
    deps.onProgress?.({
      status: 'failed',
      completedAssets: 0,
      totalAssets: 0,
      offlineReady: false,
      errorMessage: message,
    });
    return {
      ok: false,
      offlineReady: false,
      code: 'INVALID_MANIFEST',
      message,
    };
  }

  const manifest = parsed.data;
  const totalAssets = manifest.assets.length;

  deps.onProgress?.({
    status: 'caching',
    completedAssets: 0,
    totalAssets,
    offlineReady: false,
  });

  // 1. Fetch and SHA-256 verify EVERY approved asset before touching Cache Storage.
  const loaded = await loadVerifiedCompilerAssets(manifest, deps.fetchFn);
  if (!loaded.ok) {
    deps.onProgress?.({
      status: 'failed',
      completedAssets: 0,
      totalAssets,
      offlineReady: false,
      errorMessage: loaded.error.message,
    });
    return {
      ok: false,
      offlineReady: false,
      code: 'ASSET_INTEGRITY_FAILED',
      message: loaded.error.message,
    };
  }

  // 2. Write verified assets into the versioned compiler cache.
  const cacheName = getCompilerCacheName(manifest.version);
  try {
    const cache = await deps.caches.open(cacheName);
    let completedAssets = 0;

    for (const entry of manifest.assets) {
      const bytes = loaded.assets.get(entry.path);
      if (!bytes) {
        throw new Error(`Missing verified bytes for asset "${entry.path}".`);
      }
      const assetUrl = resolveManifestAssetUrl(manifest.baseUrl, entry.path);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const response = new Response(copy.buffer, {
        status: 200,
        headers: {
          'Content-Type': contentTypeForAsset(entry.path),
          'X-ResumeForge-Sha256': entry.sha256,
        },
      });
      await cache.put(assetUrl, response);
      completedAssets += 1;

      // Offline readiness remains FALSE until all assets finish caching.
      if (completedAssets < totalAssets) {
        deps.onProgress?.({
          status: 'caching',
          completedAssets,
          totalAssets,
          offlineReady: false,
        });
      }
    }

    // 3. Evict older compiler caches only after the new version is complete.
    const existingKeys = await deps.caches.keys();
    for (const key of existingKeys) {
      if (key.startsWith(COMPILER_CACHE_NAME_PREFIX) && key !== cacheName) {
        await deps.caches.delete(key);
      }
    }

    deps.onProgress?.({
      status: 'ready',
      completedAssets: totalAssets,
      totalAssets,
      offlineReady: true,
    });

    return {
      ok: true,
      offlineReady: true,
      cacheName,
      cachedAssets: totalAssets,
      manifest,
    };
  } catch (err) {
    // Clean up any partial cache on write failure so offline readiness is never falsely claimed.
    try {
      await deps.caches.delete(cacheName);
    } catch {
      // ignore cleanup error
    }
    const quotaExceeded = isQuotaError(err);
    const message = quotaExceeded
      ? 'Not enough browser storage to save the offline compiler. Free up disk space or site data, then retry offline setup.'
      : `Failed to write verified compiler assets to Cache Storage: ${err instanceof Error ? err.message : String(err)}`;
    deps.onProgress?.({
      status: 'failed',
      completedAssets: 0,
      totalAssets,
      offlineReady: false,
      errorMessage: message,
    });
    return {
      ok: false,
      offlineReady: false,
      code: quotaExceeded ? 'QUOTA_EXCEEDED' : 'CACHE_WRITE_FAILED',
      message,
    };
  }
}

/**
 * Verifies that every asset in the approved manifest is present in Cache Storage
 * AND matches its pinned SHA-256 digest before reporting offline readiness.
 */
export async function verifyCompilerPrecacheReady(
  manifestInput: unknown,
  caches: CacheStorageLike,
): Promise<boolean> {
  const parsed = compilerAssetManifestSchema.safeParse(manifestInput);
  if (!parsed.success) {
    return false;
  }
  const manifest = parsed.data;
  const cacheName = getCompilerCacheName(manifest.version);
  const existingKeys = await caches.keys();
  if (!existingKeys.includes(cacheName)) {
    return false;
  }

  const cache = await caches.open(cacheName);
  for (const entry of manifest.assets) {
    const assetUrl = resolveManifestAssetUrl(manifest.baseUrl, entry.path);
    const cached = await cache.match(assetUrl);
    if (!cached) {
      return false;
    }
    const bytes = new Uint8Array(await cached.arrayBuffer());
    if (bytes.byteLength !== entry.bytes) {
      return false;
    }
    const digest = await computeSha256Hex(bytes);
    if (digest !== entry.sha256) {
      return false;
    }
  }

  return true;
}
