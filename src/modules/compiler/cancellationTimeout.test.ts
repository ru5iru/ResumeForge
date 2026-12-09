import { describe, expect, it, vi } from 'vitest';
import {
  createBusyTexCompilerAdapter,
  hasValidPdfHeader,
  type CompilerWorkerLike,
} from './busytexAdapter';
import { createCompilerWorkerLifecycle } from './workerLifecycle';

describe('Cancellation and timeout with worker termination & recreation (RF-103)', () => {
  it('terminates a timed-out runaway worker and recreates a fresh worker so the next job succeeds', async () => {
    const validPdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    const terminateSpies: Array<ReturnType<typeof vi.fn>> = [];

    const lifecycle = createCompilerWorkerLifecycle({
      createAdapter: () =>
        createBusyTexCompilerAdapter({
          workerFactory: () => {
            const terminate = vi.fn();
            terminateSpies.push(terminate);
            const worker: CompilerWorkerLike = {
              onmessage: null,
              onerror: null,
              terminate,
              postMessage(raw: unknown) {
                const msg = raw as {
                  cmd?: string;
                  files?: Array<{ path: string; contents: string }>;
                };
                if (msg.cmd === 'init') {
                  queueMicrotask(() => {
                    worker.onmessage?.({ data: { initialized: { pdftex: '3.141592653' } } });
                  });
                  return;
                }
                if (msg.cmd === 'compile') {
                  const source = msg.files?.[0]?.contents ?? '';
                  if (source.includes('\\loop')) {
                    // Simulate non-terminating runaway TeX job
                    return;
                  }
                  queueMicrotask(() => {
                    worker.onmessage?.({
                      data: {
                        compiled: {
                          exit_code: 0,
                          pdf: validPdf,
                          log: 'Output written on main.pdf (1 page, 38 bytes).',
                        },
                      },
                    });
                  });
                }
              },
            };
            return worker;
          },
        }),
    });

    // 1. Runaway job times out and terminates worker #1
    const timeoutResult = await lifecycle.scheduleCompile({
      jobId: 'runaway-timeout',
      source: '\\documentclass{article}\\begin{document}\\loop\\repeat\\end{document}',
      timeoutMs: 100,
    });
    expect(timeoutResult.status).toBe('timeout');
    expect(terminateSpies[0]).toHaveBeenCalledTimes(1);
    expect(lifecycle.getState().spawnCount).toBe(1);
    expect(lifecycle.getState().liveAdapters).toBe(0);

    // 2. Next valid job automatically recreates worker #2 and succeeds
    const recoveredResult = await lifecycle.scheduleCompile({
      jobId: 'valid-after-timeout',
      source: '\\documentclass{article}\\begin{document}Recovered\\end{document}',
      timeoutMs: 5000,
    });
    expect(recoveredResult.status).toBe('success');
    if (recoveredResult.status === 'success') {
      expect(hasValidPdfHeader(recoveredResult.pdf)).toBe(true);
    }
    expect(lifecycle.getState().spawnCount).toBe(2);
    expect(lifecycle.getState().liveAdapters).toBe(1);

    // 3. Manual cancellation of runaway job terminates worker #2 and recreates worker #3
    const runawayPromise = lifecycle.scheduleCompile({
      jobId: 'runaway-cancel',
      source: '\\documentclass{article}\\begin{document}\\loop\\repeat\\end{document}',
      timeoutMs: 5000,
    });
    await new Promise((r) => setTimeout(r, 15));
    expect(lifecycle.cancelJob('runaway-cancel')).toBe(true);

    const cancelledResult = await runawayPromise;
    expect(cancelledResult.status).toBe('cancelled');
    expect(terminateSpies[1]).toHaveBeenCalledTimes(1);

    const afterCancelResult = await lifecycle.scheduleCompile({
      jobId: 'valid-after-cancel',
      source: '\\documentclass{article}\\begin{document}After Cancel\\end{document}',
      timeoutMs: 5000,
    });
    expect(afterCancelResult.status).toBe('success');
    expect(lifecycle.getState().spawnCount).toBe(3);

    lifecycle.dispose();
    expect(lifecycle.getState().liveAdapters).toBe(0);
  });
});
