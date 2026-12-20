import { z } from 'zod';
import { sha256HexSchema } from '../core';
import { isApprovedLocalAssetUrl } from './busytexAdapter';
import { hashBufferOffMainThread } from './sessionVerification';

const SAFE_RELATIVE_ASSET_PATH = /^[a-z0-9][a-z0-9._/-]*$/i;

export const compilerAssetEntrySchema = z
  .object({
    path: z
      .string()
      .min(1)
      .max(256)
      .refine(
        (p) => SAFE_RELATIVE_ASSET_PATH.test(p) && !p.includes('..') && !p.startsWith('/'),
        'Asset path must be a safe relative filename without path traversal',
      ),
    bytes: z.number().int().positive(),
    sha256: sha256HexSchema,
  })
  .strict();

export type CompilerAssetEntry = z.infer<typeof compilerAssetEntrySchema>;

export const compilerAssetManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    engine: z.literal('busytex'),
    version: z.string().min(1).max(160),
    baseUrl: z
      .string()
      .refine(
        isApprovedLocalAssetUrl,
        'Manifest baseUrl must be an approved same-origin local path',
      ),
    assets: z.array(compilerAssetEntrySchema).min(1).max(64),
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const seen = new Set<string>();
    manifest.assets.forEach((asset, index) => {
      if (seen.has(asset.path)) {
        ctx.addIssue({
          code: 'custom',
          path: ['assets', index, 'path'],
          message: `Duplicate asset path in manifest: ${asset.path}`,
        });
      }
      seen.add(asset.path);
    });
  });

export type CompilerAssetManifest = z.infer<typeof compilerAssetManifestSchema>;

export interface AssetResponseLike {
  readonly ok: boolean;
  readonly status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type AssetFetchLike = (url: string, init?: RequestInit) => Promise<AssetResponseLike>;

export type AssetLoadErrorCode =
  | 'INVALID_MANIFEST'
  | 'UNSAFE_ASSET_URL'
  | 'ASSET_MISSING'
  | 'ASSET_SIZE_MISMATCH'
  | 'ASSET_INTEGRITY_MISMATCH'
  | 'FETCH_ERROR';

export interface AssetLoadError {
  readonly code: AssetLoadErrorCode;
  readonly message: string;
  readonly assetPath?: string | undefined;
}

export type AssetLoadResult =
  | {
      readonly ok: true;
      readonly manifest: CompilerAssetManifest;
      readonly assets: ReadonlyMap<string, Uint8Array>;
    }
  | {
      readonly ok: false;
      readonly error: AssetLoadError;
    };

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const offThreadHex = await hashBufferOffMainThread(copy.buffer);
  if (offThreadHex !== null) {
    return offThreadHex;
  }
  const fallbackCopy = copy.buffer.byteLength === bytes.byteLength ? copy : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest('SHA-256', fallbackCopy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function joinLocalAssetUrl(baseUrl: string, relativePath: string): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}${relativePath}`;
}

/**
 * Loads and SHA-256-verifies all compiler assets declared in a versioned local manifest.
 * Fails closed on any invalid manifest, missing file, byte-length mismatch, SHA-256 mismatch,
 * or non-local URL. Never falls back to remote CDNs.
 */
export async function loadVerifiedCompilerAssets(
  manifestInput: unknown,
  fetchFn?: AssetFetchLike,
): Promise<AssetLoadResult> {
  const parsed = compilerAssetManifestSchema.safeParse(manifestInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: 'INVALID_MANIFEST',
        message: parsed.error.issues[0]?.message ?? 'Compiler asset manifest is invalid.',
      },
    };
  }

  const manifest = parsed.data;
  const fetcher: AssetFetchLike =
    fetchFn ??
    ((url, init) => {
      if (typeof fetch !== 'function') {
        return Promise.reject(new Error('Fetch API is unavailable in this environment.'));
      }
      return fetch(url, init);
    });

  const loaded = new Map<string, Uint8Array>();

  for (const entry of manifest.assets) {
    const assetUrl = joinLocalAssetUrl(manifest.baseUrl, entry.path);
    if (!isApprovedLocalAssetUrl(assetUrl)) {
      return {
        ok: false,
        error: {
          code: 'UNSAFE_ASSET_URL',
          assetPath: entry.path,
          message: `Refused to load non-local asset URL "${assetUrl}".`,
        },
      };
    }

    let response: AssetResponseLike;
    try {
      response = await fetcher(assetUrl, {
        credentials: 'same-origin',
        redirect: 'error',
      });
    } catch (err) {
      return {
        ok: false,
        error: {
          code: 'FETCH_ERROR',
          assetPath: entry.path,
          message: `Failed to fetch local asset "${entry.path}": ${err instanceof Error ? err.message : String(err)}`,
        },
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        error: {
          code: 'ASSET_MISSING',
          assetPath: entry.path,
          message: `Required local compiler asset "${entry.path}" is missing (HTTP ${response.status}). No remote fallback is permitted.`,
        },
      };
    }

    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes.byteLength !== entry.bytes) {
      return {
        ok: false,
        error: {
          code: 'ASSET_SIZE_MISMATCH',
          assetPath: entry.path,
          message: `Asset "${entry.path}" size mismatch: expected ${entry.bytes} bytes, got ${bytes.byteLength} bytes.`,
        },
      };
    }

    const actualHash = await computeSha256Hex(bytes);
    if (actualHash !== entry.sha256.toLowerCase()) {
      return {
        ok: false,
        error: {
          code: 'ASSET_INTEGRITY_MISMATCH',
          assetPath: entry.path,
          message: `Asset "${entry.path}" failed SHA-256 integrity verification.`,
        },
      };
    }

    loaded.set(entry.path, bytes);
  }

  return {
    ok: true,
    manifest,
    assets: loaded,
  };
}
