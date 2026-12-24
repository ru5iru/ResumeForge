import type { CompileAsset } from './compileAssets';
import { hasValidPdfHeader, isApprovedLocalAssetUrl } from './busytexAdapter';

export const COMPILER_PROTOCOL_VERSION = 1 as const;

export type CompileProgressStage = 'preparing' | 'compiling' | 'finalizing';

export interface WorkerInitRequest {
  readonly type: 'init';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly assetBaseUrl: string;
}

export interface WorkerCompileRequest {
  readonly type: 'compile';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly jobId: string;
  readonly source: string;
  readonly assets?: readonly CompileAsset[];
  readonly timeoutMs: number;
}

export interface WorkerCancelRequest {
  readonly type: 'cancel';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly jobId: string;
}

export type WorkerRequestMessage = WorkerInitRequest | WorkerCompileRequest | WorkerCancelRequest;

export interface WorkerReadyResponse {
  readonly type: 'ready';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly engineVersion: string;
}

export interface WorkerProgressResponse {
  readonly type: 'progress';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly jobId: string;
  readonly stage: CompileProgressStage;
  readonly line?: string | undefined;
}

export interface WorkerSuccessResultResponse {
  readonly type: 'result';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly jobId: string;
  readonly status: 'success';
  readonly pdfBuffer: ArrayBuffer;
  readonly log: string;
}

export interface WorkerFailureResultResponse {
  readonly type: 'result';
  readonly protocolVersion: typeof COMPILER_PROTOCOL_VERSION;
  readonly jobId: string;
  readonly status: 'error' | 'cancelled' | 'timeout';
  readonly code: string;
  readonly log: string;
}

export type WorkerResponseMessage =
  | WorkerReadyResponse
  | WorkerProgressResponse
  | WorkerSuccessResultResponse
  | WorkerFailureResultResponse;

export type ProtocolParseResult<T> =
  { readonly ok: true; readonly message: T } | { readonly ok: false; readonly reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const VALID_STAGES = new Set<string>(['preparing', 'compiling', 'finalizing']);
const VALID_FAILURE_STATUSES = new Set<string>(['error', 'cancelled', 'timeout']);

/**
 * Validates untrusted host->worker messages strictly, rejecting unknown message types
 * and wrong protocol versions.
 */
export function parseWorkerRequestMessage(raw: unknown): ProtocolParseResult<WorkerRequestMessage> {
  if (!isRecord(raw)) {
    return { ok: false, reason: 'Worker request must be a plain object' };
  }
  if (raw.protocolVersion !== COMPILER_PROTOCOL_VERSION) {
    return { ok: false, reason: 'Unsupported or missing protocolVersion' };
  }

  switch (raw.type) {
    case 'init': {
      if (typeof raw.assetBaseUrl !== 'string' || !isApprovedLocalAssetUrl(raw.assetBaseUrl)) {
        return { ok: false, reason: 'init.assetBaseUrl must be an approved local relative URL' };
      }
      return {
        ok: true,
        message: {
          type: 'init',
          protocolVersion: COMPILER_PROTOCOL_VERSION,
          assetBaseUrl: raw.assetBaseUrl,
        },
      };
    }
    case 'compile': {
      if (!isNonEmptyString(raw.jobId)) {
        return { ok: false, reason: 'compile.jobId must be a non-empty string' };
      }
      if (typeof raw.source !== 'string') {
        return { ok: false, reason: 'compile.source must be a string' };
      }
      if (
        typeof raw.timeoutMs !== 'number' ||
        !Number.isFinite(raw.timeoutMs) ||
        raw.timeoutMs <= 0
      ) {
        return { ok: false, reason: 'compile.timeoutMs must be a positive finite number' };
      }
      return {
        ok: true,
        message: {
          type: 'compile',
          protocolVersion: COMPILER_PROTOCOL_VERSION,
          jobId: raw.jobId,
          source: raw.source,
          timeoutMs: raw.timeoutMs,
        },
      };
    }
    case 'cancel': {
      if (!isNonEmptyString(raw.jobId)) {
        return { ok: false, reason: 'cancel.jobId must be a non-empty string' };
      }
      return {
        ok: true,
        message: {
          type: 'cancel',
          protocolVersion: COMPILER_PROTOCOL_VERSION,
          jobId: raw.jobId,
        },
      };
    }
    default:
      return { ok: false, reason: `Unknown worker request message type: ${String(raw.type)}` };
  }
}

/**
 * Validates untrusted worker->host messages strictly, rejecting unknown types
 * and non-PDF success payloads.
 */
export function parseWorkerResponseMessage(
  raw: unknown,
): ProtocolParseResult<WorkerResponseMessage> {
  if (!isRecord(raw)) {
    return { ok: false, reason: 'Worker response must be a plain object' };
  }
  if (raw.protocolVersion !== COMPILER_PROTOCOL_VERSION) {
    return { ok: false, reason: 'Unsupported or missing protocolVersion' };
  }

  switch (raw.type) {
    case 'ready': {
      if (!isNonEmptyString(raw.engineVersion)) {
        return { ok: false, reason: 'ready.engineVersion must be a non-empty string' };
      }
      return {
        ok: true,
        message: {
          type: 'ready',
          protocolVersion: COMPILER_PROTOCOL_VERSION,
          engineVersion: raw.engineVersion,
        },
      };
    }
    case 'progress': {
      if (!isNonEmptyString(raw.jobId)) {
        return { ok: false, reason: 'progress.jobId must be a non-empty string' };
      }
      if (typeof raw.stage !== 'string' || !VALID_STAGES.has(raw.stage)) {
        return { ok: false, reason: `Invalid progress stage: ${String(raw.stage)}` };
      }
      if (raw.line !== undefined && typeof raw.line !== 'string') {
        return { ok: false, reason: 'progress.line must be a string when present' };
      }
      return {
        ok: true,
        message: {
          type: 'progress',
          protocolVersion: COMPILER_PROTOCOL_VERSION,
          jobId: raw.jobId,
          stage: raw.stage as CompileProgressStage,
          ...(raw.line !== undefined ? { line: raw.line } : {}),
        },
      };
    }
    case 'result': {
      if (!isNonEmptyString(raw.jobId)) {
        return { ok: false, reason: 'result.jobId must be a non-empty string' };
      }
      if (typeof raw.log !== 'string') {
        return { ok: false, reason: 'result.log must be a string' };
      }

      if (raw.status === 'success') {
        if (!(raw.pdfBuffer instanceof ArrayBuffer)) {
          return { ok: false, reason: 'result.pdfBuffer must be an ArrayBuffer' };
        }
        const view = new Uint8Array(raw.pdfBuffer);
        if (!hasValidPdfHeader(view)) {
          return { ok: false, reason: 'result.pdfBuffer does not contain a valid %PDF- header' };
        }
        return {
          ok: true,
          message: {
            type: 'result',
            protocolVersion: COMPILER_PROTOCOL_VERSION,
            jobId: raw.jobId,
            status: 'success',
            pdfBuffer: raw.pdfBuffer,
            log: raw.log,
          },
        };
      }

      if (typeof raw.status === 'string' && VALID_FAILURE_STATUSES.has(raw.status)) {
        if (!isNonEmptyString(raw.code)) {
          return { ok: false, reason: 'result.code must be a non-empty string' };
        }
        return {
          ok: true,
          message: {
            type: 'result',
            protocolVersion: COMPILER_PROTOCOL_VERSION,
            jobId: raw.jobId,
            status: raw.status as 'error' | 'cancelled' | 'timeout',
            code: raw.code,
            log: raw.log,
          },
        };
      }

      return { ok: false, reason: `Invalid result status: ${String(raw.status)}` };
    }
    default:
      return { ok: false, reason: `Unknown worker response message type: ${String(raw.type)}` };
  }
}

/**
 * Produces an isolated, tightly sized `ArrayBuffer` copy suitable for zero-copy `postMessage`
 * transfer without detaching the caller's original `Uint8Array` or exposing extra backing bytes.
 */
export function toTransferablePdfBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function createTransferableSuccessResult(
  jobId: string,
  pdfBytes: Uint8Array,
  log: string,
): { readonly message: WorkerSuccessResultResponse; readonly transfer: Transferable[] } {
  if (!hasValidPdfHeader(pdfBytes)) {
    throw new Error('Cannot create transferable PDF result from bytes without %PDF- header');
  }
  const pdfBuffer = toTransferablePdfBuffer(pdfBytes);
  return {
    message: {
      type: 'result',
      protocolVersion: COMPILER_PROTOCOL_VERSION,
      jobId,
      status: 'success',
      pdfBuffer,
      log,
    },
    transfer: [pdfBuffer],
  };
}
