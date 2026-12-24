import { nowUtcTimestamp } from '../core';
import type { TemplateId } from '../core';
import { computeSha256Hex } from './assetLoader';
import type { CompileAsset } from './compileAssets';
import type { CompileResult } from './contract';
import type { CompilerWorkerLifecycle } from './workerLifecycle';

export interface CompileTargetKey {
  readonly resumeId: string;
  readonly revision: number;
  readonly sourceHash: string;
  readonly templateId: TemplateId;
  readonly templateVersion: string;
}

export interface CompiledPreviewArtifact extends CompileTargetKey {
  readonly jobId: string;
  readonly pdf: Uint8Array;
  readonly log: string;
  readonly compiledAt: string;
}

export interface CoordinatedCompileRequest {
  readonly resumeId: string;
  readonly revision: number;
  readonly source: string;
  readonly assets?: readonly CompileAsset[];
  readonly templateId: TemplateId;
  readonly templateVersion: string;
  readonly timeoutMs?: number;
}

export interface CoordinatedCompileOutcome {
  readonly jobId: string;
  readonly sourceHash: string;
  readonly stale: boolean;
  readonly result: CompileResult;
  readonly publishedArtifact: CompiledPreviewArtifact | null;
}

export interface LatestJobCoordinatorState {
  readonly latestSequence: number;
  readonly latestTarget: CompileTargetKey | null;
  readonly currentArtifact: CompiledPreviewArtifact | null;
  readonly compiling: boolean;
  readonly lastError: { readonly code: string; readonly log: string } | null;
}

export interface LatestJobCoordinator {
  compileLatest(request: CoordinatedCompileRequest): Promise<CoordinatedCompileOutcome>;
  getCurrentArtifact(): CompiledPreviewArtifact | null;
  getExportableArtifact(expected: CompileTargetKey): CompiledPreviewArtifact | null;
  isArtifactFresh(expected: CompileTargetKey): boolean;
  getState(): LatestJobCoordinatorState;
  reset(): void;
  dispose(): void;
}

const DEFAULT_COMPILE_TIMEOUT_MS = 15_000;

/** Source bytes alone when there are no assets (unchanged keys); source plus asset bytes otherwise. */
function hashInput(source: string, assets: readonly CompileAsset[] | undefined): Uint8Array {
  const sourceBytes = new TextEncoder().encode(source);
  if (!assets || assets.length === 0) {
    return sourceBytes;
  }
  const parts: Uint8Array[] = [sourceBytes];
  for (const asset of assets) {
    parts.push(new TextEncoder().encode(`\n%asset:${asset.path}:${asset.contents.byteLength}\n`));
    parts.push(asset.contents);
  }
  const out = new Uint8Array(parts.reduce((n, part) => n + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function keysMatch(a: CompileTargetKey | null, b: CompileTargetKey | null): boolean {
  if (!a || !b) {
    return false;
  }
  return (
    a.resumeId === b.resumeId &&
    a.revision === b.revision &&
    a.sourceHash === b.sourceHash &&
    a.templateId === b.templateId &&
    a.templateVersion === b.templateVersion
  );
}

/**
 * Revision- and SHA-256-source-hash-keyed compile coordinator.
 * Cancels superseded jobs and guarantees stale compile results can never overwrite
 * the latest preview artifact or be served for PDF export.
 */
export function createLatestJobCoordinator(
  lifecycle: CompilerWorkerLifecycle,
): LatestJobCoordinator {
  let latestSequence = 0;
  let latestJobId: string | null = null;
  let latestTarget: CompileTargetKey | null = null;
  let currentArtifact: CompiledPreviewArtifact | null = null;
  let compiling = false;
  let lastError: { readonly code: string; readonly log: string } | null = null;

  async function compileLatest(
    request: CoordinatedCompileRequest,
  ): Promise<CoordinatedCompileOutcome> {
    const sequence = ++latestSequence;
    const jobId = `compile-${sequence}-${request.resumeId}-r${request.revision}`;
    const previousJobId = latestJobId;
    latestJobId = jobId;
    compiling = true;
    lastError = null;

    if (previousJobId) {
      lifecycle.cancelJob(previousJobId);
    }

    const sourceHash = await computeSha256Hex(hashInput(request.source, request.assets));
    const target: CompileTargetKey = {
      resumeId: request.resumeId,
      revision: request.revision,
      sourceHash,
      templateId: request.templateId,
      templateVersion: request.templateVersion,
    };

    if (sequence !== latestSequence) {
      return {
        jobId,
        sourceHash,
        stale: true,
        result: {
          jobId,
          status: 'cancelled',
          code: 'SUPERSEDED',
          log: 'Superseded by a newer compile request before scheduling.',
        },
        publishedArtifact: null,
      };
    }

    latestTarget = target;

    const result = await lifecycle.scheduleCompile({
      jobId,
      source: request.source,
      ...(request.assets && request.assets.length > 0 ? { assets: request.assets } : {}),
      timeoutMs: request.timeoutMs ?? DEFAULT_COMPILE_TIMEOUT_MS,
    });

    const isStale = sequence !== latestSequence || !keysMatch(latestTarget, target);
    if (isStale) {
      return {
        jobId,
        sourceHash,
        stale: true,
        result,
        publishedArtifact: null,
      };
    }

    compiling = false;

    if (result.status === 'success') {
      const artifact: CompiledPreviewArtifact = {
        ...target,
        jobId,
        pdf: result.pdf,
        log: result.log,
        compiledAt: nowUtcTimestamp(),
      };
      currentArtifact = artifact;
      lastError = null;
      return {
        jobId,
        sourceHash,
        stale: false,
        result,
        publishedArtifact: artifact,
      };
    }

    lastError = { code: result.code, log: result.log };
    return {
      jobId,
      sourceHash,
      stale: false,
      result,
      publishedArtifact: null,
    };
  }

  function isArtifactFresh(expected: CompileTargetKey): boolean {
    return keysMatch(currentArtifact, expected);
  }

  function getExportableArtifact(expected: CompileTargetKey): CompiledPreviewArtifact | null {
    return isArtifactFresh(expected) ? currentArtifact : null;
  }

  function reset(): void {
    latestSequence += 1;
    if (latestJobId) {
      lifecycle.cancelJob(latestJobId);
      latestJobId = null;
    }
    latestTarget = null;
    currentArtifact = null;
    compiling = false;
    lastError = null;
  }

  function dispose(): void {
    reset();
    lifecycle.dispose();
  }

  return {
    compileLatest,
    getCurrentArtifact: () => currentArtifact,
    getExportableArtifact,
    isArtifactFresh,
    getState() {
      return {
        latestSequence,
        latestTarget,
        currentArtifact,
        compiling,
        lastError,
      };
    },
    reset,
    dispose,
  };
}
