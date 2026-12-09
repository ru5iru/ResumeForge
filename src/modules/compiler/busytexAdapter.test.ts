import { describe, expect, it, vi } from 'vitest';
import {
  createBusyTexCompilerAdapter,
  hasValidPdfHeader,
  isApprovedLocalAssetUrl,
  type CompilerWorkerLike,
} from './busytexAdapter';

function createMockBusyTexWorker(
  onCompile: (worker: CompilerWorkerLike, message: Record<string, unknown>) => void,
) {
  const terminate = vi.fn();
  const worker: CompilerWorkerLike = {
    onmessage: null,
    onerror: null,
    terminate,
    postMessage(raw: unknown) {
      const msg = raw as Record<string, unknown>;
      if (msg.cmd === 'init') {
        queueMicrotask(() => {
          worker.onmessage?.({ data: { initialized: { pdftex: '3.141592653' } } });
        });
        return;
      }
      if (msg.cmd === 'compile') {
        onCompile(worker, msg);
      }
    },
  };
  return { worker, terminate };
}

describe('createBusyTexCompilerAdapter (RF-099)', () => {
  it('enforces same-origin local worker asset paths and fails closed when uninitialized or given non-PDF output', async () => {
    expect(isApprovedLocalAssetUrl('/compiler/busytex/worker.js')).toBe(true);
    expect(isApprovedLocalAssetUrl('./worker.js')).toBe(true);
    expect(isApprovedLocalAssetUrl('https://cdn.example.invalid/worker.js')).toBe(false);
    expect(isApprovedLocalAssetUrl('//cdn.example.invalid/worker.js')).toBe(false);
    expect(isApprovedLocalAssetUrl('/compiler/../etc/passwd')).toBe(false);

    expect(() =>
      createBusyTexCompilerAdapter({ workerUrl: 'https://cdn.example.invalid/busytex.js' }),
    ).toThrow(/Rejected unapproved worker URL/);

    // Fails closed before initialize() — never returns stub success
    const uninit = createBusyTexCompilerAdapter();
    const beforeInit = await uninit.compile({
      jobId: 'job-0',
      source: '\\documentclass{article}\\begin{document}Hi\\end{document}',
      timeoutMs: 5000,
    });
    expect(beforeInit.status).toBe('error');
    if (beforeInit.status !== 'success') {
      expect(beforeInit.code).toBe('NOT_INITIALIZED');
    }

    // Rejects invalid/non-PDF bytes (no stub success)
    const { worker } = createMockBusyTexWorker((w) => {
      queueMicrotask(() => {
        w.onmessage?.({
          data: {
            compiled: {
              exit_code: 0,
              pdf: new TextEncoder().encode('NOT_A_PDF'),
              log: 'Fake output',
            },
          },
        });
      });
    });

    const adapter = createBusyTexCompilerAdapter({ workerFactory: () => worker });
    await adapter.initialize();
    const invalidPdfResult = await adapter.compile({
      jobId: 'job-bad-pdf',
      source: '\\documentclass{article}\\begin{document}Hi\\end{document}',
      timeoutMs: 5000,
    });
    expect(invalidPdfResult.status).toBe('error');
    if (invalidPdfResult.status !== 'success') {
      expect(invalidPdfResult.code).toBe('INVALID_PDF_OUTPUT');
    }
    adapter.dispose();
  });

  it('compiles valid fixture to verified %PDF- bytes and terminates worker on cancel and timeout', async () => {
    const validPdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    expect(hasValidPdfHeader(validPdfBytes)).toBe(true);

    let mode: 'success' | 'hang' = 'success';
    let lastTerminate: ReturnType<typeof vi.fn> | null = null;

    const adapter = createBusyTexCompilerAdapter({
      workerFactory: () => {
        const mock = createMockBusyTexWorker((w) => {
          if (mode === 'success') {
            queueMicrotask(() => {
              w.onmessage?.({ data: { print: 'This is pdfTeX' } });
              w.onmessage?.({
                data: {
                  compiled: {
                    exit_code: 0,
                    pdf: validPdfBytes,
                    log: 'Output written on main.pdf (1 page, 42 bytes).',
                  },
                },
              });
            });
          }
        });
        lastTerminate = mock.terminate;
        return mock.worker;
      },
    });

    await adapter.initialize();
    const okResult = await adapter.compile({
      jobId: 'job-1',
      source: '\\documentclass{article}\\begin{document}Hello\\end{document}',
      timeoutMs: 5000,
    });
    expect(okResult.status).toBe('success');
    if (okResult.status === 'success') {
      expect(hasValidPdfHeader(okResult.pdf)).toBe(true);
      expect(okResult.log).toContain('Output written on main.pdf');
    }

    // Cancellation terminates worker immediately
    mode = 'hang';
    const cancelPromise = adapter.compile({
      jobId: 'job-cancel',
      source: '\\documentclass{article}\\begin{document}\\loop\\repeat\\end{document}',
      timeoutMs: 5000,
    });
    adapter.cancel('job-cancel');
    const cancelResult = await cancelPromise;
    expect(cancelResult.status).toBe('cancelled');
    expect(lastTerminate).toHaveBeenCalledTimes(1);

    // Timeout terminates worker after re-init
    await adapter.initialize();
    const timeoutResult = await adapter.compile({
      jobId: 'job-timeout',
      source: '\\documentclass{article}\\begin{document}\\loop\\repeat\\end{document}',
      timeoutMs: 100,
    });
    expect(timeoutResult.status).toBe('timeout');
    expect(lastTerminate).toHaveBeenCalledTimes(1);

    adapter.dispose();
  });
});
