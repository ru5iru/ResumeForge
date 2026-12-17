import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  allowCompilerDownload,
  isCompilerCached,
  mayDownloadCompilerUnprompted,
} from './compilerDownload';

function fakeCaches(entries: Record<string, number>) {
  return {
    keys: async () => Object.keys(entries),
    open: async (name: string) => ({ keys: async () => new Array(entries[name]).fill(null) }),
  } as unknown as CacheStorage;
}

describe('compiler download disclosure (RF-251)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not allow an unprompted download on a first visit', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('caches', fakeCaches({ 'resumeforge-shell-1': 5 }));
    expect(await mayDownloadCompilerUnprompted()).toBe(false);
  });

  it('allows it once the person has asked, or already has the compiler', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    vi.stubGlobal('caches', fakeCaches({ 'resumeforge-compiler-1': 7 }));
    expect(await mayDownloadCompilerUnprompted()).toBe(true);

    vi.stubGlobal('caches', fakeCaches({}));
    allowCompilerDownload();
    expect(await mayDownloadCompilerUnprompted()).toBe(true);
  });

  it('ignores an empty compiler cache left by a failed attempt', async () => {
    expect(await isCompilerCached(fakeCaches({ 'resumeforge-compiler-1': 0 }))).toBe(false);
  });
});
