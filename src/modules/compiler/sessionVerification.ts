/**
 * Session-scoped compiler integrity verification cache and off-main-thread SHA-256 helper (RF-293).
 *
 * Security invariants:
 * - Held strictly in JS heap memory for the current page session (never persisted to localStorage),
 *   so every fresh page load runs full SHA-256 verification against `manifest.json`.
 * - Keyed by worker URL -> verified manifest SHA-256 hex digest; if the manifest changes or an
 *   integrity error occurs, cached trust is cleared and full verification runs.
 */

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const OFF_THREAD_HASH_THRESHOLD_BYTES = 256 * 1024;
const HASH_WORKER_URL = './compiler/worker.js';

const sessionVerifiedManifestByWorker = new Map<string, string>();
let lastSkippedRehash = false;

export function getSessionVerifiedManifestHash(workerUrl: string): string | undefined {
  return sessionVerifiedManifestByWorker.get(workerUrl);
}

export function recordSessionVerifiedManifestHash(
  workerUrl: string,
  manifestHash: string,
  skippedRehash = false,
): void {
  if (SHA256_HEX_RE.test(manifestHash)) {
    sessionVerifiedManifestByWorker.set(workerUrl, manifestHash);
    lastSkippedRehash = skippedRehash;
  }
}

export function clearSessionVerifiedManifestHashes(): void {
  sessionVerifiedManifestByWorker.clear();
  lastSkippedRehash = false;
}

export function wasLastWorkerInitRehashSkipped(): boolean {
  return lastSkippedRehash;
}

let hashWorker: Worker | null = null;
let nextHashId = 1;
const pendingHashes = new Map<
  number,
  { resolve: (hex: string) => void; reject: (err: Error) => void }
>();

function teardownHashWorker(reason?: Error): void {
  if (hashWorker) {
    hashWorker.onmessage = null;
    hashWorker.onerror = null;
    hashWorker.terminate();
    hashWorker = null;
  }
  if (reason) {
    for (const entry of pendingHashes.values()) {
      entry.reject(reason);
    }
    pendingHashes.clear();
  }
}

function getHashWorker(): Worker | null {
  if (typeof Worker === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  if (hashWorker) {
    return hashWorker;
  }
  try {
    const worker = new Worker(HASH_WORKER_URL);
    worker.onmessage = (event: MessageEvent<unknown>) => {
      const msg = event.data as { sha256Id?: number; hex?: string; error?: string } | null;
      if (!msg || typeof msg.sha256Id !== 'number') return;
      const pending = pendingHashes.get(msg.sha256Id);
      if (!pending) return;
      pendingHashes.delete(msg.sha256Id);
      if (typeof msg.hex === 'string') {
        pending.resolve(msg.hex);
      } else {
        pending.reject(new Error(msg.error ?? 'Worker SHA-256 failed'));
      }
    };
    worker.onerror = (err) => {
      teardownHashWorker(new Error(err.message || 'Hash worker error'));
    };
    hashWorker = worker;
    return worker;
  } catch {
    return null;
  }
}

/**
 * Computes SHA-256 hex off the main thread for buffers >= 256 KiB when a browser Web Worker
 * is available, transferring the buffer copy to avoid duplicating memory. Falls back cleanly
 * to `crypto.subtle.digest` in Node/Vitest or if the worker is unavailable.
 */
export async function hashBufferOffMainThread(buffer: ArrayBuffer): Promise<string | null> {
  if (buffer.byteLength < OFF_THREAD_HASH_THRESHOLD_BYTES) {
    return null;
  }
  const worker = getHashWorker();
  if (!worker) {
    return null;
  }
  const id = nextHashId;
  nextHashId += 1;
  return new Promise<string | null>((resolve) => {
    pendingHashes.set(id, {
      resolve: (hex) => resolve(hex),
      reject: () => resolve(null),
    });
    try {
      worker.postMessage({ cmd: 'sha256', id, buffer }, [buffer]);
    } catch {
      pendingHashes.delete(id);
      teardownHashWorker();
      resolve(null);
    }
  });
}
