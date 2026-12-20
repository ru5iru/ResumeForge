import {
  compilerAssetManifestSchema,
  computeSha256Hex,
  type AssetFetchLike,
  type CompilerAssetManifest,
} from '../compiler';

export const COMPILER_CACHE_NAME_PREFIX = 'resumeforge-compiler-';
export const COMPILER_STAGING_CACHE_PREFIX = 'resumeforge-staging-compiler-';

export type CompilerPrecacheStatus = 'idle' | 'caching' | 'ready' | 'failed';

export interface CompilerPrecacheProgress {
  readonly status: CompilerPrecacheStatus;
  readonly completedAssets: number;
  readonly totalAssets: number;
  readonly downloadedBytes?: number | undefined;
  readonly totalBytes?: number | undefined;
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

export function getCompilerStagingCacheName(manifestVersion: string): string {
  return `${COMPILER_STAGING_CACHE_PREFIX}${manifestVersion}`;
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

async function readResponseBytesWithProgress(
  response: Awaited<ReturnType<AssetFetchLike>>,
  expectedBytes: number,
  onChunk?: (bytesRead: number) => void,
): Promise<Uint8Array> {
  const maybeStream = (response as { body?: ReadableStream<Uint8Array> | null }).body;
  if (!maybeStream || typeof maybeStream.getReader !== 'function') {
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    onChunk?.(bytes.byteLength);
    return bytes;
  }

  const reader = maybeStream.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      received += value.byteLength;
      onChunk?.(Math.min(received, expectedBytes));
    }
  }
  const combined = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

/**
 * Fetches, SHA-256-verifies, and caches all approved local compiler assets and
 * TeX package bundles into a versioned Cache Storage bucket one file at a time.
 *
 * RF-294 invariants:
 * - Each verified file is written into a separate staging cache (`resumeforge-staging-compiler-*`)
 *   and released immediately so peak memory stays <= the single largest file + overhead.
 * - On mid-download failure, already-verified files remain in the staging cache so a retry
 *   fetches only missing or corrupted files.
 * - The live cache (`resumeforge-compiler-*`) is promoted ONLY after EVERY asset in the manifest
 *   is verified in staging; it is never half-promoted.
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
      downloadedBytes: 0,
      totalBytes: 0,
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
  const totalBytes = manifest.assets.reduce((sum, entry) => sum + entry.bytes, 0);
  const stagingCacheName = getCompilerStagingCacheName(manifest.version);
  const cacheName = getCompilerCacheName(manifest.version);

  deps.onProgress?.({
    status: 'caching',
    completedAssets: 0,
    totalAssets,
    downloadedBytes: 0,
    totalBytes,
    offlineReady: false,
  });

  // 1. Fetch, verify, and stage one asset at a time (reusing already-verified staged files on retry).
  // Open staging cache lazily so an immediate failure on asset #1 creates zero cache buckets.
  let completedAssets = 0;
  let downloadedBytes = 0;
  let stagingCache: CacheLike | null = null;
  try {
    const existingKeys = await deps.caches.keys();
    if (existingKeys.includes(stagingCacheName)) {
      stagingCache = await deps.caches.open(stagingCacheName);
    }
  } catch {
    stagingCache = null;
  }

  for (const entry of manifest.assets) {
    const assetUrl = resolveManifestAssetUrl(manifest.baseUrl, entry.path);

    // Reuse an already-verified file from the staging cache on retry.
    let reused = false;
    if (stagingCache) {
      try {
        const staged = await stagingCache.match(assetUrl);
        if (staged) {
          const stagedBytes = new Uint8Array(await staged.arrayBuffer());
          if (
            stagedBytes.byteLength === entry.bytes &&
            (await computeSha256Hex(stagedBytes)) === entry.sha256
          ) {
            reused = true;
          }
        }
      } catch {
        reused = false;
      }
    }

    if (reused) {
      completedAssets += 1;
      downloadedBytes += entry.bytes;
      if (completedAssets < totalAssets) {
        deps.onProgress?.({
          status: 'caching',
          completedAssets,
          totalAssets,
          downloadedBytes,
          totalBytes,
          offlineReady: false,
        });
      }
      continue;
    }

    // Fetch and verify this single asset, emitting incremental byte progress.
    let bytes: Uint8Array;
    try {
      const response = await deps.fetchFn(assetUrl, { credentials: 'same-origin' });
      if (!response.ok) {
        const message = `Compiler asset "${entry.path}" failed to load (HTTP ${response.status}).`;
        deps.onProgress?.({
          status: 'failed',
          completedAssets,
          totalAssets,
          downloadedBytes,
          totalBytes,
          offlineReady: false,
          errorMessage: message,
        });
        return {
          ok: false,
          offlineReady: false,
          code: 'ASSET_INTEGRITY_FAILED',
          message,
        };
      }
      const baseDownloaded = downloadedBytes;
      bytes = await readResponseBytesWithProgress(response, entry.bytes, (chunkRead) => {
        deps.onProgress?.({
          status: 'caching',
          completedAssets,
          totalAssets,
          downloadedBytes: Math.min(totalBytes, baseDownloaded + chunkRead),
          totalBytes,
          offlineReady: false,
        });
      });
    } catch (err) {
      const message = `Failed to fetch compiler asset "${entry.path}": ${err instanceof Error ? err.message : String(err)}`;
      deps.onProgress?.({
        status: 'failed',
        completedAssets,
        totalAssets,
        downloadedBytes,
        totalBytes,
        offlineReady: false,
        errorMessage: message,
      });
      return {
        ok: false,
        offlineReady: false,
        code: 'ASSET_INTEGRITY_FAILED',
        message,
      };
    }

    if (bytes.byteLength !== entry.bytes) {
      const message = `Compiler asset "${entry.path}" size mismatch: expected ${entry.bytes} bytes, got ${bytes.byteLength}.`;
      deps.onProgress?.({
        status: 'failed',
        completedAssets,
        totalAssets,
        downloadedBytes,
        totalBytes,
        offlineReady: false,
        errorMessage: message,
      });
      return {
        ok: false,
        offlineReady: false,
        code: 'ASSET_INTEGRITY_FAILED',
        message,
      };
    }

    const digest = await computeSha256Hex(bytes);
    if (digest !== entry.sha256) {
      const message = `Compiler asset "${entry.path}" failed SHA-256 integrity verification.`;
      deps.onProgress?.({
        status: 'failed',
        completedAssets,
        totalAssets,
        downloadedBytes,
        totalBytes,
        offlineReady: false,
        errorMessage: message,
      });
      return {
        ok: false,
        offlineReady: false,
        code: 'ASSET_INTEGRITY_FAILED',
        message,
      };
    }

    try {
      if (!stagingCache) {
        stagingCache = await deps.caches.open(stagingCacheName);
      }
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await stagingCache.put(
        assetUrl,
        new Response(copy.buffer, {
          status: 200,
          headers: {
            'Content-Type': contentTypeForAsset(entry.path),
            'X-ResumeForge-Sha256': entry.sha256,
          },
        }),
      );
    } catch (err) {
      const quotaExceeded = isQuotaError(err);
      if (quotaExceeded) {
        try {
          await deps.caches.delete(stagingCacheName);
        } catch {
          // ignore cleanup error
        }
      }
      const message = quotaExceeded
        ? 'Not enough browser storage to save the offline compiler. Free up disk space or site data, then retry offline setup.'
        : `Failed to write verified compiler asset "${entry.path}" to staging cache: ${err instanceof Error ? err.message : String(err)}`;
      deps.onProgress?.({
        status: 'failed',
        completedAssets,
        totalAssets,
        downloadedBytes,
        totalBytes,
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

    completedAssets += 1;
    downloadedBytes += entry.bytes;
    if (completedAssets < totalAssets) {
      deps.onProgress?.({
        status: 'caching',
        completedAssets,
        totalAssets,
        downloadedBytes,
        totalBytes,
        offlineReady: false,
      });
    }
  }

  // 2. Promote all verified assets from staging into the live versioned compiler cache.
  try {
    if (!stagingCache) {
      stagingCache = await deps.caches.open(stagingCacheName);
    }
    const liveCache = await deps.caches.open(cacheName);
    for (const entry of manifest.assets) {
      const assetUrl = resolveManifestAssetUrl(manifest.baseUrl, entry.path);
      const staged = await stagingCache.match(assetUrl);
      if (!staged) {
        throw new Error(`Missing staged verified bytes for asset "${entry.path}".`);
      }
      const buffer = await staged.arrayBuffer();
      await liveCache.put(
        assetUrl,
        new Response(buffer, {
          status: 200,
          headers: {
            'Content-Type': contentTypeForAsset(entry.path),
            'X-ResumeForge-Sha256': entry.sha256,
          },
        }),
      );
    }

    // 3. Clean up staging cache and evict older compiler caches only after promotion succeeds.
    await deps.caches.delete(stagingCacheName);
    const existingKeys = await deps.caches.keys();
    for (const key of existingKeys) {
      if (
        (key.startsWith(COMPILER_CACHE_NAME_PREFIX) && key !== cacheName) ||
        key.startsWith(COMPILER_STAGING_CACHE_PREFIX)
      ) {
        await deps.caches.delete(key);
      }
    }

    deps.onProgress?.({
      status: 'ready',
      completedAssets: totalAssets,
      totalAssets,
      downloadedBytes: totalBytes,
      totalBytes,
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
    // Clean up any partial live cache on promotion failure so offline readiness is never half-promoted.
    try {
      await deps.caches.delete(cacheName);
    } catch {
      // ignore cleanup error
    }
    const quotaExceeded = isQuotaError(err);
    const message = quotaExceeded
      ? 'Not enough browser storage to save the offline compiler. Free up disk space or site data, then retry offline setup.'
      : `Failed to promote verified compiler assets to Cache Storage: ${err instanceof Error ? err.message : String(err)}`;
    deps.onProgress?.({
      status: 'failed',
      completedAssets,
      totalAssets,
      downloadedBytes,
      totalBytes,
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
