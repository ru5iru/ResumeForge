import { PHOTO_MAX_BYTES, photoToBytes } from '../core';
import type { ResumePhoto } from '../core';

/** The only binary file a compile may carry (ADR-0011): the resume headshot, as `photo.jpg`. */
export const PHOTO_ASSET_PATH = 'photo.jpg';
export const MAX_COMPILE_ASSETS = 1;
export const MAX_COMPILE_ASSET_BYTES = PHOTO_MAX_BYTES;

/** A binary file written next to `main.tex` before compiling. */
export interface CompileAsset {
  readonly path: string;
  readonly contents: Uint8Array;
}

export type CompileAssetErrorCode =
  | 'ASSET_PATH_NOT_ALLOWED'
  | 'ASSET_TOO_MANY'
  | 'ASSET_TOO_LARGE'
  | 'ASSET_INVALID_FORMAT'
  | 'ASSET_DUPLICATE';

export interface CompileAssetError {
  readonly code: CompileAssetErrorCode;
  readonly message: string;
}

const PHOTO_REFERENCE = /\\includegraphics\s*(?:\[[^\]]*\])?\s*\{\s*photo\.jpg\s*\}/;

/** True when the LaTeX source asks for the headshot file. */
export function sourceReferencesPhoto(source: string): boolean {
  return PHOTO_REFERENCE.test(source);
}

/**
 * Assets for a compile: the headshot is attached only when the document has one and the source
 * actually includes it. Documents without a photo, and sources that do not use it, compile exactly
 * as before with no extra files.
 */
export function buildCompileAssets(
  photo: ResumePhoto | undefined,
  source: string,
): readonly CompileAsset[] {
  if (!photo || !sourceReferencesPhoto(source)) {
    return [];
  }
  return [{ path: PHOTO_ASSET_PATH, contents: photoToBytes(photo) }];
}

/** Returns the first problem with a set of assets, or null when they are acceptable. */
export function validateCompileAssets(
  assets: readonly CompileAsset[] | undefined,
): CompileAssetError | null {
  if (!assets || assets.length === 0) {
    return null;
  }
  if (assets.length > MAX_COMPILE_ASSETS) {
    return {
      code: 'ASSET_TOO_MANY',
      message: `A compile can carry at most ${MAX_COMPILE_ASSETS} extra file.`,
    };
  }
  const seen = new Set<string>();
  for (const asset of assets) {
    if (asset.path !== PHOTO_ASSET_PATH) {
      return {
        code: 'ASSET_PATH_NOT_ALLOWED',
        message: `Only ${PHOTO_ASSET_PATH} may be attached to a compile.`,
      };
    }
    if (seen.has(asset.path)) {
      return { code: 'ASSET_DUPLICATE', message: `${asset.path} was attached twice.` };
    }
    seen.add(asset.path);
    if (asset.contents.byteLength > MAX_COMPILE_ASSET_BYTES) {
      return {
        code: 'ASSET_TOO_LARGE',
        message: `${asset.path} (${asset.contents.byteLength} bytes) exceeds the ${MAX_COMPILE_ASSET_BYTES} byte limit.`,
      };
    }
    const c = asset.contents;
    if (c.byteLength < 3 || c[0] !== 0xff || c[1] !== 0xd8 || c[2] !== 0xff) {
      return {
        code: 'ASSET_INVALID_FORMAT',
        message: `${asset.path} is not a JPEG image.`,
      };
    }
  }
  return null;
}

/** Worker `files` entries for a compile: main.tex plus any validated assets. */
export function buildWorkerFiles(
  source: string,
  assets: readonly CompileAsset[] | undefined,
): Array<{ path: string; contents: string | Uint8Array }> {
  return [
    { path: 'main.tex', contents: source },
    ...(assets ?? []).map((asset) => ({
      path: asset.path,
      contents: new Uint8Array(asset.contents),
    })),
  ];
}
