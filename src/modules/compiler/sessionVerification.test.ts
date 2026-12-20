import { afterEach, describe, expect, it } from 'vitest';
import {
  clearSessionVerifiedManifestHashes,
  createBusyTexCompilerAdapter,
  getSessionVerifiedManifestHash,
  wasLastWorkerInitRehashSkipped,
  type CompilerWorkerLike,
} from './index';

const MOCK_MANIFEST_HASH = 'a'.repeat(64);

describe('RF-293: session-cached compiler verification', () => {
  afterEach(() => {
    clearSessionVerifiedManifestHashes();
  });

  it('remembers verifiedManifestHash across worker restarts in the same session and clears on integrity error', async () => {
    const sentMessages: unknown[] = [];

    const makeFactory = (mode: 'ok' | 'fail') => (): CompilerWorkerLike => ({
      onmessage: null,
      onerror: null,
      postMessage(message: unknown) {
        sentMessages.push(message);
        const msg = message as { cmd?: string; verifiedManifestHash?: string };
        queueMicrotask(() => {
          if (mode === 'fail') {
            this.onmessage?.({
              data: { exception: 'Compiler file failed its integrity check.' },
            });
            return;
          }
          const skippedRehash = msg.verifiedManifestHash === MOCK_MANIFEST_HASH;
          this.onmessage?.({
            data: {
              initialized: { pdftex: 'ok' },
              verifiedManifestHash: MOCK_MANIFEST_HASH,
              skippedRehash,
            },
          });
        });
      },
      terminate() {
        // noop
      },
    });

    // 1. First init in session has no trusted manifest hash
    const first = createBusyTexCompilerAdapter({
      workerUrl: '/compiler/worker.js',
      workerFactory: makeFactory('ok'),
    });
    await first.initialize();
    expect(sentMessages[0]).toEqual({ cmd: 'init' });
    expect(getSessionVerifiedManifestHash('/compiler/worker.js')).toBe(MOCK_MANIFEST_HASH);
    expect(wasLastWorkerInitRehashSkipped()).toBe(false);
    first.dispose();

    // 2. Restarted worker in same session passes verifiedManifestHash and skips full re-hash
    const second = createBusyTexCompilerAdapter({
      workerUrl: '/compiler/worker.js',
      workerFactory: makeFactory('ok'),
    });
    await second.initialize();
    expect(sentMessages[1]).toEqual({ cmd: 'init', verifiedManifestHash: MOCK_MANIFEST_HASH });
    expect(wasLastWorkerInitRehashSkipped()).toBe(true);
    second.dispose();

    // 3. Integrity error clears session verification so next attempt starts untrusted
    const failing = createBusyTexCompilerAdapter({
      workerUrl: '/compiler/worker.js',
      workerFactory: makeFactory('fail'),
    });
    await expect(failing.initialize()).rejects.toThrow(/integrity check/i);
    expect(getSessionVerifiedManifestHash('/compiler/worker.js')).toBeUndefined();
    failing.dispose();
  });
});
