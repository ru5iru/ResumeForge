/**
 * The PDF compiler is large, so it is only downloaded after the person has been told
 * the size and asked for it (RF-251).
 */
import { COMPILER_CACHE_NAME_PREFIX } from './compilerPrecache';

export const COMPILER_DOWNLOAD_SIZE_LABEL = 'about 125 MB';

const CONSENT_KEY = 'resumeforge.compilerDownload';

/** Remembers that the person asked for the compiler, so later visits keep it up to date. */
export function allowCompilerDownload(): void {
  try {
    localStorage.setItem(CONSENT_KEY, 'allowed');
  } catch {
    // Storage blocked: the person is simply asked again next visit.
  }
}

export function hasCompilerDownloadConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'allowed';
  } catch {
    return false;
  }
}

/** True when a verified compiler cache already exists on this device. */
export async function isCompilerCached(
  cachesApi: Pick<CacheStorage, 'keys' | 'open'> | undefined = globalThis.caches,
): Promise<boolean> {
  if (!cachesApi) return false;
  try {
    for (const name of await cachesApi.keys()) {
      if (!name.startsWith(COMPILER_CACHE_NAME_PREFIX)) continue;
      if ((await (await cachesApi.open(name)).keys()).length > 0) return true;
    }
  } catch {
    // Unreadable cache: treated as not downloaded.
  }
  return false;
}

/** Startup may only fetch the compiler for someone who already has it or asked for it. */
export async function mayDownloadCompilerUnprompted(): Promise<boolean> {
  return hasCompilerDownloadConsent() || (await isCompilerCached());
}
