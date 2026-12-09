import { describe, expect, it } from 'vitest';
import type { CompileRequest, CompileResult, CompilerPort } from './contract';
import { createCompilerWorkerLifecycle } from './workerLifecycle';

function createTrackedFakeAdapter(
  options: { readonly initDelayMs?: number; readonly compileDelayMs?: number } = {},
) {
  let disposed = false;
  let inFlightCount = 0;
  let maxConcurrent = 0;

  const adapter: CompilerPort = {
    async initialize() {
      if (options.initDelayMs) {
        await new Promise((r) => setTimeout(r, options.initDelayMs));
      }
    },
    async compile(request: CompileRequest): Promise<CompileResult> {
      inFlightCount += 1;
      maxConcurrent = Math.max(maxConcurrent, inFlightCount);
      if (options.compileDelayMs) {
        await new Promise((r) => setTimeout(r, options.compileDelayMs));
      }
      inFlightCount -= 1;
      return {
        jobId: request.jobId,
        status: 'success',
        pdf: new TextEncoder().encode('%PDF-1.4\n%%EOF'),
        log: `compiled ${request.jobId}`,
      };
    },
    cancel() {},
    dispose() {
      disposed = true;
    },
  };

  return {
    adapter,
    isDisposed: () => disposed,
    getMaxConcurrent: () => maxConcurrent,
  };
}

describe('createCompilerWorkerLifecycle (RF-102)', () => {
  it('coalesces concurrent init calls, serializes jobs to one active compile, and leaves zero orphan workers across repeated init/dispose', async () => {
    const trackers: Array<ReturnType<typeof createTrackedFakeAdapter>> = [];

    const lifecycle = createCompilerWorkerLifecycle({
      createAdapter: () => {
        const tracked = createTrackedFakeAdapter({ initDelayMs: 10, compileDelayMs: 15 });
        trackers.push(tracked);
        return tracked.adapter;
      },
    });

    // Concurrent init calls spawn only ONE worker
    await Promise.all([lifecycle.initialize(), lifecycle.initialize(), lifecycle.initialize()]);
    expect(lifecycle.getState().spawnCount).toBe(1);
    expect(lifecycle.getState().liveAdapters).toBe(1);

    // Concurrent scheduleCompile calls execute strictly one at a time
    const [r1, r2] = await Promise.all([
      lifecycle.scheduleCompile({ jobId: 'j1', source: 'doc1', timeoutMs: 5000 }),
      lifecycle.scheduleCompile({ jobId: 'j2', source: 'doc2', timeoutMs: 5000 }),
    ]);
    expect(r1.status).toBe('success');
    expect(r2.status).toBe('success');
    expect(trackers[0]!.getMaxConcurrent()).toBe(1);

    // Repeated init/dispose cycles leave zero orphan workers
    lifecycle.dispose();
    expect(lifecycle.getState().liveAdapters).toBe(0);
    expect(trackers.every((t) => t.isDisposed())).toBe(true);

    // Mid-init disposal cleans up immediately
    const midInitLifecycle = createCompilerWorkerLifecycle({
      createAdapter: () => {
        const tracked = createTrackedFakeAdapter({ initDelayMs: 25 });
        trackers.push(tracked);
        return tracked.adapter;
      },
    });
    const pendingInit = midInitLifecycle.initialize();
    midInitLifecycle.dispose();
    await pendingInit;
    expect(midInitLifecycle.getState().liveAdapters).toBe(0);
    expect(trackers.every((t) => t.isDisposed())).toBe(true);
  });
});
