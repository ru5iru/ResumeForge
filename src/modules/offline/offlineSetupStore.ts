import type { CompilerPrecacheProgress } from './compilerPrecache';
import { runOfflineSetup, type OfflineSetupDeps, type OfflineSetupResult } from './offlineSetup';

type Listener = (progress: CompilerPrecacheProgress | null) => void;

let current: CompilerPrecacheProgress | null = null;
let inFlight: Promise<OfflineSetupResult> | null = null;
const listeners = new Set<Listener>();

function publish(next: CompilerPrecacheProgress | null): void {
  current = next;
  for (const listener of listeners) {
    listener(next);
  }
}

export function getOfflineSetupProgress(): CompilerPrecacheProgress | null {
  return current;
}

export function subscribeOfflineSetup(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper: forget previous runs. */
export function resetOfflineSetupStore(): void {
  inFlight = null;
  publish(null);
}

function createBrowserDeps(): OfflineSetupDeps | null {
  if (typeof window === 'undefined' || typeof caches === 'undefined') {
    return null;
  }
  return {
    fetchFn: (url, init) => fetch(url, init),
    caches,
    baseUri: document.baseURI,
    estimateStorage:
      typeof navigator !== 'undefined' && navigator.storage?.estimate
        ? () => navigator.storage.estimate()
        : undefined,
    onProgress: publish,
  };
}

/**
 * Starts (or joins) the single offline compiler setup. Concurrent callers share
 * one run, so a double trigger never downloads the assets twice; a failed run can
 * be started again, which is what the Retry button does.
 */
export function startOfflineSetup(
  overrides?: Partial<OfflineSetupDeps>,
): Promise<OfflineSetupResult> {
  if (inFlight) {
    return inFlight;
  }
  const base = createBrowserDeps();
  const deps = base ? { ...base, ...overrides } : overrides;
  if (!deps || !deps.fetchFn || !deps.caches || !deps.baseUri) {
    return Promise.resolve({
      ok: false,
      code: 'CACHE_WRITE_FAILED',
      message: 'Offline setup is not supported in this browser.',
    });
  }
  const run = runOfflineSetup({
    ...deps,
    onProgress: overrides?.onProgress ?? publish,
  } as OfflineSetupDeps)
    .catch((err: unknown): OfflineSetupResult => {
      const message = `Offline setup failed: ${err instanceof Error ? err.message : String(err)}`;
      publish({
        status: 'failed',
        completedAssets: 0,
        totalAssets: current?.totalAssets ?? 0,
        offlineReady: false,
        errorMessage: message,
      });
      return { ok: false, code: 'CACHE_WRITE_FAILED', message };
    })
    .finally(() => {
      inFlight = null;
    });
  inFlight = run;
  return run;
}
