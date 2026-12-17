import type { ResumeDocument } from '../core';
import {
  resumeRepository,
  type ResumeRepository,
  type StorageError,
  type StorageResult,
  type UpdateResumePatch,
} from './resumeRepository';

export type AutosaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export interface AutosaveState {
  readonly status: AutosaveStatus;
  readonly resumeId: string;
  readonly revision: number;
  readonly lastSavedAt: string | null;
  readonly error: StorageError | null;
  readonly hasPendingChanges: boolean;
}

export interface AutosaveOptions {
  readonly resumeId: string;
  readonly initialRevision: number;
  readonly debounceMs?: number;
  readonly repository?: Pick<ResumeRepository, 'update'>;
  readonly onStateChange?: (state: AutosaveState) => void;
  readonly onSaved?: (document: ResumeDocument) => void;
}

export interface NavigationEventTarget {
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface AutosaveController {
  schedule(patch: UpdateResumePatch): void;
  flush(): Promise<StorageResult<ResumeDocument> | null>;
  /**
   * Waits for any running save, then keeps queued drafts from writing until released, so a
   * direct repository write cannot use the same revision as an autosave.
   */
  hold(): Promise<() => void>;
  clearPending(): void;
  getState(): AutosaveState;
  syncRevision(revision: number): void;
  attachNavigationFlush(target?: NavigationEventTarget): () => void;
  dispose(): void;
}

const DEFAULT_DEBOUNCE_MS = 500;

function mergePatches(base: UpdateResumePatch, next: UpdateResumePatch): UpdateResumePatch {
  const mergedLayout =
    base.layout || next.layout
      ? {
          ...(base.layout ?? {}),
          ...(next.layout ?? {}),
        }
      : undefined;

  const hasSummary = 'summary' in next || 'summary' in base;
  const summaryValue = 'summary' in next ? next.summary : base.summary;

  return {
    ...base,
    ...next,
    ...(hasSummary ? { summary: summaryValue } : {}),
    ...(mergedLayout !== undefined ? { layout: mergedLayout } : {}),
  };
}

export function createAutosaveService(options: AutosaveOptions): AutosaveController {
  const repo = options.repository ?? resumeRepository;
  const debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_DEBOUNCE_MS);

  let currentRevision = options.initialRevision;
  let status: AutosaveStatus = 'idle';
  let lastSavedAt: string | null = null;
  let lastError: StorageError | null = null;
  let pendingPatch: UpdateResumePatch | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlightLoop: Promise<StorageResult<ResumeDocument> | null> | null = null;
  let disposed = false;
  // Set while a caller writes the resume directly; queued drafts wait for it (RF-260).
  let held: Promise<void> | null = null;
  const detachCallbacks: Array<() => void> = [];

  function snapshotState(): AutosaveState {
    return {
      status,
      resumeId: options.resumeId,
      revision: currentRevision,
      lastSavedAt,
      error: lastError,
      hasPendingChanges: pendingPatch !== null || inFlightLoop !== null,
    };
  }

  function emitState(): void {
    options.onStateChange?.(snapshotState());
  }

  function clearDebounce(): void {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  async function drainQueue(): Promise<StorageResult<ResumeDocument> | null> {
    let lastResult: StorageResult<ResumeDocument> | null = null;

    while (pendingPatch !== null && !disposed) {
      if (held) {
        await held;
        continue;
      }
      const patchToSave = pendingPatch;
      pendingPatch = null;
      status = 'saving';
      lastError = null;
      emitState();

      const result = await repo.update(options.resumeId, currentRevision, patchToSave);
      lastResult = result;

      if (result.ok) {
        currentRevision = result.value.revision;
        lastSavedAt = result.value.updatedAt;
        options.onSaved?.(result.value);
        if (pendingPatch === null) {
          status = 'saved';
          lastError = null;
          emitState();
        }
      } else {
        // Re-queue unsaved patch on failure so caller never loses edits silently
        pendingPatch = pendingPatch ? mergePatches(patchToSave, pendingPatch) : patchToSave;
        status = 'error';
        lastError = result.error;
        emitState();
        break;
      }
    }

    return lastResult;
  }

  function runSerializedSave(): Promise<StorageResult<ResumeDocument> | null> {
    clearDebounce();
    if (inFlightLoop !== null) {
      return inFlightLoop;
    }
    if (pendingPatch === null || disposed) {
      return Promise.resolve(null);
    }

    const loopPromise = drainQueue().finally(() => {
      inFlightLoop = null;
      // Ensure final hasPendingChanges reflects idle state after loop resolves
      if (!disposed && status === 'saved') {
        emitState();
      }
    });
    inFlightLoop = loopPromise;
    return loopPromise;
  }

  function schedule(patch: UpdateResumePatch): void {
    if (disposed) {
      return;
    }
    pendingPatch = pendingPatch ? mergePatches(pendingPatch, patch) : { ...patch };
    status = 'dirty';
    lastError = null;
    emitState();

    clearDebounce();
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void runSerializedSave();
    }, debounceMs);
  }

  async function flush(): Promise<StorageResult<ResumeDocument> | null> {
    clearDebounce();
    if (disposed) {
      return null;
    }

    let result: StorageResult<ResumeDocument> | null = null;
    if (inFlightLoop !== null) {
      result = await inFlightLoop;
    }
    if (pendingPatch !== null && status !== 'error') {
      result = await runSerializedSave();
    } else if (pendingPatch !== null && status === 'error') {
      // Explicit flush retries after a transient error
      result = await runSerializedSave();
    }
    return result;
  }

  async function hold(): Promise<() => void> {
    while (held || inFlightLoop) {
      await (held ?? inFlightLoop);
    }
    let open: () => void = () => undefined;
    held = new Promise<void>((resolve) => {
      open = resolve;
    });
    return () => {
      held = null;
      open();
    };
  }

  function clearPending(): void {
    clearDebounce();
    pendingPatch = null;
    if (status === 'dirty') {
      status = 'idle';
      emitState();
    }
  }

  function syncRevision(revision: number): void {
    if (Number.isInteger(revision) && revision >= 1) {
      currentRevision = revision;
      if (status === 'error' && lastError?.kind === 'conflict') {
        lastError = null;
        status = pendingPatch ? 'dirty' : 'idle';
      }
      emitState();
    }
  }

  function attachNavigationFlush(target?: NavigationEventTarget): () => void {
    const resolvedTarget =
      target ?? (typeof window !== 'undefined' ? (window as NavigationEventTarget) : undefined);
    if (!resolvedTarget) {
      return () => undefined;
    }

    const handlePageHide = () => {
      if (pendingPatch !== null) {
        void flush();
      }
    };

    const handleBeforeUnload = (event: Event) => {
      if (pendingPatch !== null || inFlightLoop !== null) {
        void flush();
        event.preventDefault();
      }
    };

    const handleVisibilityChange = () => {
      if (
        typeof globalThis.document !== 'undefined' &&
        globalThis.document.visibilityState === 'hidden' &&
        pendingPatch !== null
      ) {
        void flush();
      }
    };

    resolvedTarget.addEventListener('pagehide', handlePageHide);
    resolvedTarget.addEventListener('beforeunload', handleBeforeUnload);
    if (typeof globalThis.document !== 'undefined') {
      globalThis.document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    const detach = () => {
      resolvedTarget.removeEventListener('pagehide', handlePageHide);
      resolvedTarget.removeEventListener('beforeunload', handleBeforeUnload);
      if (typeof globalThis.document !== 'undefined') {
        globalThis.document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
    detachCallbacks.push(detach);
    return detach;
  }

  function dispose(): void {
    disposed = true;
    clearDebounce();
    while (detachCallbacks.length > 0) {
      const detach = detachCallbacks.pop();
      detach?.();
    }
  }

  return {
    schedule,
    flush,
    clearPending,
    hold,
    getState: snapshotState,
    syncRevision,
    attachNavigationFlush,
    dispose,
  };
}
