import {
  buildCompileAssets,
  buildWorkerFiles,
  hasValidPdfHeader,
  validateCompileAssets,
  parseCompilerLog,
  type CompiledPreviewArtifact,
  type CompilerDiagnostic,
  type CompileTargetKey,
} from '../../modules/compiler';
import { nowUtcTimestamp, type ResumeDocument, type SourceMode } from '../../modules/core';
import { detectUnsupportedLatexScripts } from '../../modules/templates';

export interface BusyTexCompileInput {
  readonly document: ResumeDocument;
  readonly target: CompileTargetKey;
  readonly source: string;
  readonly mode: SourceMode;
}

export type BusyTexCompileOutcome =
  | {
      readonly ok: true;
      readonly artifact: CompiledPreviewArtifact;
    }
  | {
      readonly ok: false;
      readonly cancelled?: boolean;
      readonly errorMessage: string;
      readonly diagnostics: readonly CompilerDiagnostic[];
    };

export interface BusyTexWorkerMessage {
  readonly progress?: { readonly phase: string; readonly message: string };
  readonly print?: string;
  readonly initialized?: unknown;
  readonly compiled?: {
    readonly pdf?: Uint8Array | ArrayBuffer | null;
    readonly log?: string;
    readonly exit_code?: number;
  };
  readonly exception?: string;
}

export interface BusyTexWorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: { readonly data: BusyTexWorkerMessage }) => void) | null;
  onerror: ((event: { readonly message?: string }) => void) | null;
}

export interface BusyTexRuntimeOptions {
  readonly workerFactory?: () => BusyTexWorkerLike;
  readonly initTimeoutMs?: number;
  readonly compileTimeoutMs?: number;
  readonly onProgress?: (message: string) => void;
}

const DEFAULT_INIT_TIMEOUT_MS = 90_000;
const DEFAULT_COMPILE_TIMEOUT_MS = 30_000;

const FORBIDDEN_TEX_PATTERNS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly message: string;
}> = [
  {
    pattern: /\\write18\b/i,
    message: 'Shell escape (\\write18) is disabled in ResumeForge local compilation.',
  },
  {
    pattern: /\\(?:input|include|openin)\s*\{?\s*(?:\/|[A-Za-z]:\\|\.\.)/,
    message: 'External or path-traversal file reads are blocked in sandboxed compilation.',
  },
];

export function validateLatexSource(source: string): CompilerDiagnostic[] {
  const diagnostics: CompilerDiagnostic[] = [];
  const lines = source.split(/\r?\n/);

  if (source.trim().length === 0) {
    diagnostics.push({
      id: 'busytex-empty-source',
      severity: 'error',
      line: 1,
      message: 'LaTeX source is empty.',
      rawExcerpt: '',
    });
    return diagnostics;
  }

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? '';
    for (const rule of FORBIDDEN_TEX_PATTERNS) {
      if (rule.pattern.test(line)) {
        diagnostics.push({
          id: `busytex-forbidden-${idx + 1}`,
          severity: 'error',
          line: idx + 1,
          message: rule.message,
          rawExcerpt: line.trim(),
        });
      }
    }
  }

  if (!source.includes('\\begin{document}')) {
    diagnostics.push({
      id: 'busytex-missing-begin-doc',
      severity: 'error',
      line: 1,
      message: 'Missing \\begin{document} environment.',
      rawExcerpt: lines[0] ?? '',
    });
  }

  if (!source.includes('\\end{document}')) {
    diagnostics.push({
      id: 'busytex-missing-end-doc',
      severity: 'error',
      line: lines.length,
      message: 'Missing \\end{document} terminator.',
      rawExcerpt: lines[lines.length - 1] ?? '',
    });
  }

  const scriptWarnings = detectUnsupportedLatexScripts(source);
  for (const warning of scriptWarnings) {
    diagnostics.push({
      id: `busytex-unsupported-script-${warning.script.toLowerCase()}`,
      severity: 'error',
      line: warning.firstLine,
      message: warning.message,
      rawExcerpt: warning.sampleChars.join(' '),
    });
  }

  return diagnostics;
}

function createDefaultWorker(): BusyTexWorkerLike {
  const workerUrl = new URL('./compiler/worker.js', window.location.href);
  return new Worker(workerUrl) as unknown as BusyTexWorkerLike;
}

let sharedWorker: BusyTexWorkerLike | null = null;
let sharedWorkerInitialized = false;

export function resetBusyTexWorker(): void {
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // Ignore termination errors on already-closed workers.
    }
    sharedWorker = null;
  }
  sharedWorkerInitialized = false;
}

async function ensureWorkerReady(
  workerFactory: () => BusyTexWorkerLike,
  initTimeoutMs: number,
  signal?: AbortSignal,
  onProgress?: (message: string) => void,
): Promise<BusyTexWorkerLike> {
  if (sharedWorker && sharedWorkerInitialized) {
    return sharedWorker;
  }

  resetBusyTexWorker();
  onProgress?.('Downloading and initializing local TeX engine (~77 MB once)…');

  const worker = workerFactory();
  sharedWorker = worker;

  await new Promise<void>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      resetBusyTexWorker();
      reject(err);
    };

    const onAbort = () => {
      fail(new DOMException('Compilation was cancelled.', 'AbortError'));
    };

    const timer = setTimeout(() => {
      fail(new Error('The PDF compiler took too long to start. Try compiling again.'));
    }, initTimeoutMs);

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = ({ data }) => {
      if (data?.progress?.message) {
        onProgress?.(data.progress.message);
        return;
      }
      if (data?.exception) {
        fail(new Error(data.exception));
        return;
      }
      if (data?.initialized !== undefined) {
        if (settled) return;
        settled = true;
        cleanup();
        sharedWorkerInitialized = true;
        resolve();
      }
    };

    worker.onerror = () => {
      fail(new Error('The PDF compiler could not start. Check your connection and try again.'));
    };

    worker.postMessage({ cmd: 'init' });
  });

  return worker;
}

/**
 * Compiles LaTeX source to a real PDF using the hardened same-origin BusyTeX
 * WebAssembly worker (TeX Live 2026.0 pdfLaTeX, shell-escape disabled, zero
 * external runtime requests).
 */
export async function compileResumeWithBusyTex(
  input: BusyTexCompileInput,
  signal?: AbortSignal,
  options: BusyTexRuntimeOptions = {},
): Promise<BusyTexCompileOutcome> {
  if (signal?.aborted) {
    return {
      ok: false,
      cancelled: true,
      errorMessage: 'Compilation was cancelled.',
      diagnostics: [],
    };
  }

  const preflightDiagnostics = validateLatexSource(input.source);
  if (preflightDiagnostics.length > 0) {
    return {
      ok: false,
      errorMessage: `Fix ${preflightDiagnostics.length} problem(s) before compiling.`,
      diagnostics: preflightDiagnostics,
    };
  }

  const assets = buildCompileAssets(input.document.photo, input.source);
  const assetError = validateCompileAssets(assets);
  if (assetError) {
    return {
      ok: false,
      errorMessage: assetError.message,
      diagnostics: [
        {
          id: `busytex-${assetError.code.toLowerCase()}`,
          severity: 'error',
          line: null,
          message: assetError.message,
          rawExcerpt: assetError.code,
        },
      ],
    };
  }

  const workerFactory = options.workerFactory ?? createDefaultWorker;
  const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
  const compileTimeoutMs = options.compileTimeoutMs ?? DEFAULT_COMPILE_TIMEOUT_MS;

  let worker: BusyTexWorkerLike;
  try {
    worker = await ensureWorkerReady(workerFactory, initTimeoutMs, signal, options.onProgress);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        cancelled: true,
        errorMessage: 'Compilation was cancelled.',
        diagnostics: [],
      };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errorMessage: msg,
      diagnostics: [
        {
          id: 'busytex-init-error',
          severity: 'error',
          line: null,
          message: msg,
          rawExcerpt: msg,
        },
      ],
    };
  }

  options.onProgress?.('Compiling your PDF…');

  return new Promise<BusyTexCompileOutcome>((resolve) => {
    let settled = false;
    const logChunks: string[] = [];

    const finish = (outcome: BusyTexCompileOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      worker.onmessage = null;
      worker.onerror = null;
      resolve(outcome);
    };

    const onAbort = () => {
      resetBusyTexWorker();
      finish({
        ok: false,
        cancelled: true,
        errorMessage: 'Compilation was cancelled.',
        diagnostics: [],
      });
    };

    const timer = setTimeout(() => {
      resetBusyTexWorker();
      finish({
        ok: false,
        errorMessage: `Compilation timed out after ${Math.round(compileTimeoutMs / 1000)}s and was terminated.`,
        diagnostics: [
          {
            id: 'busytex-timeout',
            severity: 'error',
            line: null,
            message: 'Compilation exceeded time limit and the worker was terminated.',
            rawExcerpt: 'timeout',
          },
        ],
      });
    }, compileTimeoutMs);

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = ({ data }) => {
      if (typeof data?.print === 'string') {
        logChunks.push(data.print);
        return;
      }

      if (data?.exception) {
        resetBusyTexWorker();
        const parsed = parseCompilerLog(logChunks.join('\n'));
        finish({
          ok: false,
          errorMessage: 'The PDF compiler stopped unexpectedly. Try compiling again.',
          diagnostics:
            parsed.diagnostics.length > 0
              ? parsed.diagnostics
              : [
                  {
                    id: 'busytex-exception',
                    severity: 'error',
                    line: null,
                    message: data.exception,
                    rawExcerpt: data.exception,
                  },
                ],
        });
        return;
      }

      if (data?.compiled) {
        const rawLog = [data.compiled.log ?? '', ...logChunks].filter(Boolean).join('\n');
        const parsed = parseCompilerLog(rawLog);
        const rawPdf = data.compiled.pdf;
        const pdfBytes =
          rawPdf instanceof Uint8Array
            ? rawPdf
            : rawPdf instanceof ArrayBuffer
              ? new Uint8Array(rawPdf)
              : null;

        if (!pdfBytes || pdfBytes.byteLength === 0 || !hasValidPdfHeader(pdfBytes)) {
          const firstError = parsed.diagnostics.find((d) => d.severity === 'error');
          finish({
            ok: false,
            errorMessage:
              firstError?.message ??
              'LaTeX compilation failed without producing a valid PDF document.',
            diagnostics:
              parsed.diagnostics.length > 0
                ? parsed.diagnostics
                : [
                    {
                      id: 'busytex-compile-failed',
                      severity: 'error',
                      line: null,
                      message: 'The compiler finished without producing a PDF.',
                      rawExcerpt: rawLog.slice(-400),
                    },
                  ],
          });
          return;
        }

        const artifact: CompiledPreviewArtifact = {
          ...input.target,
          jobId: `busytex-${input.target.resumeId}-r${input.target.revision}-${Date.now()}`,
          pdf: pdfBytes,
          log: parsed.boundedLog,
          compiledAt: nowUtcTimestamp(),
        };

        finish({ ok: true, artifact });
      }
    };

    worker.onerror = () => {
      resetBusyTexWorker();
      const message = 'The PDF compiler stopped unexpectedly. Try compiling again.';
      finish({
        ok: false,
        errorMessage: message,
        diagnostics: [
          {
            id: 'busytex-worker-error',
            severity: 'error',
            line: null,
            message,
            rawExcerpt: message,
          },
        ],
      });
    };

    worker.postMessage({
      cmd: 'compile',
      files: buildWorkerFiles(input.source, assets),
      main_tex_path: 'main.tex',
    });
  });
}
