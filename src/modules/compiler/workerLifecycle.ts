import { createBusyTexCompilerAdapter } from './busytexAdapter';
import type { CompileRequest, CompileResult, CompilerPort } from './contract';

export type WorkerLifecycleStatus =
  'uninitialized' | 'initializing' | 'ready' | 'compiling' | 'disposed';

export interface WorkerLifecycleSnapshot {
  readonly status: WorkerLifecycleStatus;
  readonly activeJobId: string | null;
  readonly queuedCount: number;
  readonly spawnCount: number;
  readonly disposedCount: number;
  readonly liveAdapters: number;
}

export interface CompilerWorkerLifecycleOptions {
  readonly createAdapter?: () => CompilerPort;
}

export interface CompilerWorkerLifecycle {
  initialize(): Promise<void>;
  scheduleCompile(request: CompileRequest): Promise<CompileResult>;
  cancelActiveJob(jobId?: string): void;
  cancelJob(jobId: string): boolean;
  dispose(): void;
  getState(): WorkerLifecycleSnapshot;
}

interface QueuedCompileJob {
  readonly request: CompileRequest;
  readonly resolve: (result: CompileResult) => void;
}

/**
 * Manages a single-worker, single-active-job compiler lifecycle.
 * Coalesces concurrent initializations, serializes compile jobs on one worker,
 * and guarantees repeated init/dispose cycles (including mid-init disposal) leave zero orphan workers.
 */
export function createCompilerWorkerLifecycle(
  options: CompilerWorkerLifecycleOptions = {},
): CompilerWorkerLifecycle {
  const createAdapter = options.createAdapter ?? (() => createBusyTexCompilerAdapter());

  let adapter: CompilerPort | null = null;
  let status: WorkerLifecycleStatus = 'uninitialized';
  let activeJobId: string | null = null;
  let initPromise: Promise<void> | null = null;
  let drainPromise: Promise<void> | null = null;
  let spawnCount = 0;
  let disposedCount = 0;
  let generation = 0;
  const queue: QueuedCompileJob[] = [];

  const isDisposed = (): boolean => status === 'disposed';

  function disposeCurrentAdapter(): void {
    if (!adapter) {
      return;
    }
    const toDispose = adapter;
    adapter = null;
    disposedCount += 1;
    toDispose.dispose();
  }

  async function initialize(): Promise<void> {
    if (status === 'ready' || status === 'compiling') {
      return;
    }
    if (initPromise) {
      return initPromise;
    }

    const myGeneration = ++generation;
    status = 'initializing';
    const nextAdapter = createAdapter();
    adapter = nextAdapter;
    spawnCount += 1;

    const currentInit = nextAdapter
      .initialize()
      .then(() => {
        if (generation !== myGeneration) {
          // Disposed while initializing -> ensure adapter is terminated and not leaked
          if (adapter === nextAdapter) {
            disposeCurrentAdapter();
          } else {
            nextAdapter.dispose();
          }
          return;
        }
        status = 'ready';
      })
      .catch((err) => {
        if (adapter === nextAdapter) {
          disposeCurrentAdapter();
        }
        if (generation === myGeneration) {
          status = 'uninitialized';
        }
        throw err;
      })
      .finally(() => {
        if (initPromise === currentInit) {
          initPromise = null;
        }
      });

    initPromise = currentInit;
    return currentInit;
  }

  async function drainQueue(): Promise<void> {
    try {
      while (queue.length > 0) {
        const next = queue.shift()!;
        if (isDisposed()) {
          next.resolve({
            jobId: next.request.jobId,
            status: 'cancelled',
            code: 'DISPOSED',
            log: 'Compiler lifecycle was disposed before job started.',
          });
          continue;
        }

        try {
          if (!adapter || status === 'uninitialized' || status === 'initializing') {
            await initialize();
          }
        } catch (err) {
          next.resolve({
            jobId: next.request.jobId,
            status: 'error',
            code: 'INIT_FAILED',
            log: err instanceof Error ? err.message : String(err),
          });
          continue;
        }

        if (!adapter || isDisposed()) {
          next.resolve({
            jobId: next.request.jobId,
            status: 'cancelled',
            code: 'DISPOSED',
            log: 'Compiler lifecycle was disposed before job started.',
          });
          continue;
        }

        const currentAdapter = adapter;
        status = 'compiling';
        activeJobId = next.request.jobId;
        const result = await currentAdapter.compile(next.request);
        activeJobId = null;

        if (result.status === 'cancelled' || result.status === 'timeout') {
          // Worker was terminated on abort/timeout -> dispose and recreate cleanly on next job
          if (adapter === currentAdapter) {
            disposeCurrentAdapter();
          }
          if (!isDisposed()) {
            status = 'uninitialized';
          }
        } else if (status === 'compiling') {
          status = 'ready';
        }

        next.resolve(result);
      }
    } finally {
      drainPromise = null;
      if (queue.length > 0 && !isDisposed()) {
        drainPromise = drainQueue();
      }
    }
  }

  function scheduleCompile(request: CompileRequest): Promise<CompileResult> {
    if (status === 'disposed') {
      return Promise.resolve({
        jobId: request.jobId,
        status: 'cancelled',
        code: 'DISPOSED',
        log: 'Compiler lifecycle has been disposed.',
      });
    }

    return new Promise<CompileResult>((resolve) => {
      queue.push({ request, resolve });
      if (!drainPromise) {
        drainPromise = drainQueue();
      }
    });
  }

  function cancelActiveJob(jobId?: string): void {
    if (!adapter || !activeJobId) {
      return;
    }
    if (jobId !== undefined && jobId !== activeJobId) {
      return;
    }
    adapter.cancel(activeJobId);
  }

  function cancelJob(jobId: string): boolean {
    if (activeJobId === jobId && adapter) {
      adapter.cancel(jobId);
      return true;
    }
    const idx = queue.findIndex((item) => item.request.jobId === jobId);
    if (idx >= 0) {
      const [removed] = queue.splice(idx, 1);
      removed?.resolve({
        jobId,
        status: 'cancelled',
        code: 'CANCELLED',
        log: 'Queued compile job cancelled before execution.',
      });
      return true;
    }
    return false;
  }

  function dispose(): void {
    generation += 1;
    status = 'disposed';
    activeJobId = null;
    initPromise = null;

    while (queue.length > 0) {
      const pending = queue.shift()!;
      pending.resolve({
        jobId: pending.request.jobId,
        status: 'cancelled',
        code: 'DISPOSED',
        log: 'Compiler lifecycle disposed.',
      });
    }

    disposeCurrentAdapter();
  }

  return {
    initialize,
    scheduleCompile,
    cancelActiveJob,
    cancelJob,
    dispose,
    getState() {
      return {
        status,
        activeJobId,
        queuedCount: queue.length,
        spawnCount,
        disposedCount,
        liveAdapters: spawnCount - disposedCount,
      };
    },
  };
}
