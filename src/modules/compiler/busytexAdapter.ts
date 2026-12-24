import { buildWorkerFiles, validateCompileAssets } from './compileAssets';
import type { CompileRequest, CompileResult, CompilerPort } from './contract';
import {
  clearSessionVerifiedManifestHashes,
  getSessionVerifiedManifestHash,
  recordSessionVerifiedManifestHash,
} from './sessionVerification';

export interface CompilerWorkerMessageEvent {
  readonly data: unknown;
}

export interface CompilerWorkerErrorEvent {
  readonly message?: string;
}

export interface CompilerWorkerLike {
  onmessage: ((event: CompilerWorkerMessageEvent) => void) | null;
  onerror: ((event: CompilerWorkerErrorEvent) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

export interface BusyTexAdapterOptions {
  /** Same-origin relative path to the hardened BusyTeX worker script. */
  readonly workerUrl?: string;
  /** Maximum milliseconds to wait for worker initialization. */
  readonly initTimeoutMs?: number;
  /** Optional custom worker factory (defaults to browser `new Worker(workerUrl)`). */
  readonly workerFactory?: (workerUrl: string) => CompilerWorkerLike;
}

interface BusyTexWorkerCompilePayload {
  readonly pdf?: Uint8Array;
  readonly log?: string;
  readonly exit_code?: number;
}

interface BusyTexWorkerMessage {
  readonly initialized?: unknown;
  readonly verifiedManifestHash?: unknown;
  readonly skippedRehash?: unknown;
  readonly print?: unknown;
  readonly compiled?: BusyTexWorkerCompilePayload;
  readonly exception?: unknown;
}

const DEFAULT_WORKER_URL = '/compiler/busytex/worker.js';
const DEFAULT_INIT_TIMEOUT_MS = 30_000;
const MAX_SOURCE_BYTES = 512 * 1024;
const MAX_LOG_CHARS = 64 * 1024;

// Reject any remote origin, protocol-relative URL, or non-local scheme
const REMOTE_OR_UNSAFE_URL_PATTERN = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

export function isApprovedLocalAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length === 0 || REMOTE_OR_UNSAFE_URL_PATTERN.test(trimmed)) {
    return false;
  }
  if (trimmed.includes('..') || /[\p{Cc}\s]/u.test(trimmed)) {
    return false;
  }
  return trimmed.startsWith('/') || trimmed.startsWith('./');
}

export function hasValidPdfHeader(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

function truncateLog(log: string): string {
  if (log.length <= MAX_LOG_CHARS) {
    return log;
  }
  return `${log.slice(0, MAX_LOG_CHARS)}\n[log truncated]`;
}

/**
 * BusyTeX WebAssembly `CompilerPort` implementation.
 * Drives the hardened same-origin BusyTeX worker with shell_escape=false and remote_endpoint=null,
 * validates real `%PDF-` output bytes (never stubbing success), and enforces single-job,
 * timeout, and cancellation termination semantics.
 */
export function createBusyTexCompilerAdapter(options: BusyTexAdapterOptions = {}): CompilerPort {
  const workerUrl = options.workerUrl ?? DEFAULT_WORKER_URL;
  const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;

  if (!isApprovedLocalAssetUrl(workerUrl)) {
    throw new Error(
      `Rejected unapproved worker URL "${workerUrl}": only same-origin local relative paths are permitted.`,
    );
  }

  let worker: CompilerWorkerLike | null = null;
  let initialized = false;
  let disposed = false;
  let activeJob: {
    readonly jobId: string;
    readonly resolve: (result: CompileResult) => void;
    readonly timer: ReturnType<typeof setTimeout>;
    logLines: string[];
  } | null = null;

  function terminateWorker(): void {
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      worker = null;
    }
    initialized = false;
  }

  function finishActiveJob(result: CompileResult): void {
    if (!activeJob) {
      return;
    }
    const job = activeJob;
    activeJob = null;
    clearTimeout(job.timer);
    job.resolve(result);
  }

  function createWorkerInstance(): CompilerWorkerLike {
    if (options.workerFactory) {
      return options.workerFactory(workerUrl);
    }
    if (typeof Worker === 'undefined') {
      throw new Error(
        'Web Worker API is unavailable in this environment; BusyTeX requires a browser Worker with approved local assets.',
      );
    }
    return new Worker(workerUrl) as unknown as CompilerWorkerLike;
  }

  async function initialize(): Promise<void> {
    if (disposed) {
      throw new Error('Compiler adapter has been disposed.');
    }
    if (initialized && worker) {
      return;
    }

    terminateWorker();
    const instance = createWorkerInstance();
    worker = instance;

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        terminateWorker();
        reject(new Error(`BusyTeX worker initialization timed out after ${initTimeoutMs}ms.`));
      }, initTimeoutMs);

      instance.onmessage = (event) => {
        const msg = event.data as BusyTexWorkerMessage | null;
        if (!msg || typeof msg !== 'object') {
          return;
        }
        if ('initialized' in msg && msg.initialized !== undefined) {
          clearTimeout(timer);
          if (typeof msg.verifiedManifestHash === 'string') {
            recordSessionVerifiedManifestHash(
              workerUrl,
              msg.verifiedManifestHash,
              msg.skippedRehash === true,
            );
          }
          initialized = true;
          resolve();
          return;
        }
        if ('exception' in msg && msg.exception !== undefined) {
          clearTimeout(timer);
          clearSessionVerifiedManifestHashes();
          terminateWorker();
          reject(new Error(String(msg.exception)));
        }
      };

      instance.onerror = (err) => {
        clearTimeout(timer);
        terminateWorker();
        reject(new Error(err.message ?? 'BusyTeX worker failed during initialization.'));
      };

      const verifiedManifestHash = getSessionVerifiedManifestHash(workerUrl);
      instance.postMessage(
        verifiedManifestHash ? { cmd: 'init', verifiedManifestHash } : { cmd: 'init' },
      );
    });
  }

  async function compile(request: CompileRequest): Promise<CompileResult> {
    if (disposed) {
      return {
        jobId: request.jobId,
        status: 'error',
        code: 'DISPOSED',
        log: 'Compiler adapter has been disposed.',
      };
    }

    if (!initialized || !worker) {
      return {
        jobId: request.jobId,
        status: 'error',
        code: 'NOT_INITIALIZED',
        log: 'Compiler adapter must be initialized with approved local assets before compiling.',
      };
    }

    if (activeJob !== null) {
      return {
        jobId: request.jobId,
        status: 'error',
        code: 'COMPILER_BUSY',
        log: `Compile job "${activeJob.jobId}" is already in progress.`,
      };
    }

    if (request.source.trim().length === 0) {
      return {
        jobId: request.jobId,
        status: 'error',
        code: 'EMPTY_SOURCE',
        log: 'LaTeX source is empty.',
      };
    }

    const byteLength = new TextEncoder().encode(request.source).byteLength;
    if (byteLength > MAX_SOURCE_BYTES) {
      return {
        jobId: request.jobId,
        status: 'error',
        code: 'SOURCE_TOO_LARGE',
        log: `LaTeX source (${byteLength} bytes) exceeds maximum limit (${MAX_SOURCE_BYTES} bytes).`,
      };
    }

    const assetError = validateCompileAssets(request.assets);
    if (assetError) {
      return {
        jobId: request.jobId,
        status: 'error',
        code: assetError.code,
        log: assetError.message,
      };
    }

    const timeoutMs = Math.max(100, request.timeoutMs);
    const currentWorker = worker;

    return new Promise<CompileResult>((resolve) => {
      const logLines: string[] = [];

      const timer = setTimeout(() => {
        terminateWorker();
        finishActiveJob({
          jobId: request.jobId,
          status: 'timeout',
          code: 'COMPILE_TIMEOUT',
          log: truncateLog(
            [...logLines, `Compilation timed out after ${timeoutMs}ms; worker terminated.`].join(
              '\n',
            ),
          ),
        });
      }, timeoutMs);

      activeJob = {
        jobId: request.jobId,
        resolve,
        timer,
        logLines,
      };

      currentWorker.onmessage = (event) => {
        const msg = event.data as BusyTexWorkerMessage | null;
        if (!msg || typeof msg !== 'object') {
          return;
        }
        if (typeof msg.print === 'string') {
          logLines.push(msg.print);
          return;
        }
        if ('exception' in msg && msg.exception !== undefined) {
          terminateWorker();
          finishActiveJob({
            jobId: request.jobId,
            status: 'error',
            code: 'WORKER_EXCEPTION',
            log: truncateLog([...logLines, String(msg.exception)].join('\n')),
          });
          return;
        }
        if (msg.compiled) {
          const compiledLog = truncateLog(
            typeof msg.compiled.log === 'string' && msg.compiled.log.length > 0
              ? msg.compiled.log
              : logLines.join('\n'),
          );
          const pdfBytes = msg.compiled.pdf;
          const exitCode = msg.compiled.exit_code ?? (pdfBytes ? 0 : 1);

          if (exitCode !== 0 || !(pdfBytes instanceof Uint8Array) || !hasValidPdfHeader(pdfBytes)) {
            finishActiveJob({
              jobId: request.jobId,
              status: 'error',
              code: exitCode !== 0 ? 'COMPILE_FAILED' : 'INVALID_PDF_OUTPUT',
              log:
                compiledLog ||
                'Compiler did not produce a valid PDF document (missing %PDF- signature).',
            });
            return;
          }

          finishActiveJob({
            jobId: request.jobId,
            status: 'success',
            pdf: new Uint8Array(pdfBytes),
            log: compiledLog,
          });
        }
      };

      currentWorker.onerror = (err) => {
        terminateWorker();
        finishActiveJob({
          jobId: request.jobId,
          status: 'error',
          code: 'WORKER_ERROR',
          log: truncateLog(
            [...logLines, err.message ?? 'BusyTeX worker encountered a runtime error.'].join('\n'),
          ),
        });
      };

      currentWorker.postMessage({
        cmd: 'compile',
        files: buildWorkerFiles(request.source, request.assets),
        main_tex_path: 'main.tex',
      });
    });
  }

  function cancel(jobId: string): void {
    if (!activeJob || activeJob.jobId !== jobId) {
      return;
    }
    const partialLog = truncateLog(
      [...activeJob.logLines, 'Compilation cancelled by user.'].join('\n'),
    );
    terminateWorker();
    finishActiveJob({
      jobId,
      status: 'cancelled',
      code: 'CANCELLED',
      log: partialLog,
    });
  }

  function dispose(): void {
    disposed = true;
    if (activeJob) {
      const { jobId } = activeJob;
      terminateWorker();
      finishActiveJob({
        jobId,
        status: 'cancelled',
        code: 'DISPOSED',
        log: 'Compiler adapter disposed.',
      });
    } else {
      terminateWorker();
    }
  }

  return {
    initialize,
    compile,
    cancel,
    dispose,
  };
}
