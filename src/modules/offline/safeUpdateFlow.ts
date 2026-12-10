export const SW_ACTIVATE_UPDATE_MESSAGE_TYPE = 'RESUMEFORGE_ACTIVATE_UPDATE' as const;

export interface SafeUpdatePreconditions {
  readonly hasWaitingWorker: boolean;
  readonly hasUnsavedChanges: boolean;
  readonly isCompiling: boolean;
  readonly userConfirmed: boolean;
}

export type SafeUpdateBlockReason =
  'NO_WAITING_WORKER' | 'UNSAVED_CHANGES' | 'COMPILE_IN_FLIGHT' | 'USER_NOT_CONFIRMED';

export interface SafeUpdateReadiness {
  readonly canActivate: boolean;
  readonly blockReasons: readonly SafeUpdateBlockReason[];
}

export interface WaitingServiceWorkerLike {
  postMessage(message: { readonly type: typeof SW_ACTIVATE_UPDATE_MESSAGE_TYPE }): void;
}

export interface SafeUpdateActivationDeps {
  readonly waitingWorker: WaitingServiceWorkerLike | null;
  readonly flushSave?: () => Promise<boolean>;
}

export type SafeUpdateActivationResult =
  | { readonly ok: true; readonly activated: true; readonly flushedSave: boolean }
  | {
      readonly ok: false;
      readonly activated: false;
      readonly reason: SafeUpdateBlockReason | 'SAVE_FLUSH_FAILED';
      readonly message: string;
    };

/**
 * Evaluates whether a waiting Service Worker update can safely activate now.
 * Never permits activation while a PDF compile is in flight or before user confirmation.
 */
export function evaluateSafeUpdateReadiness(
  preconditions: SafeUpdatePreconditions,
): SafeUpdateReadiness {
  const blockReasons: SafeUpdateBlockReason[] = [];

  if (!preconditions.hasWaitingWorker) {
    blockReasons.push('NO_WAITING_WORKER');
  }
  if (preconditions.isCompiling) {
    blockReasons.push('COMPILE_IN_FLIGHT');
  }
  if (preconditions.hasUnsavedChanges) {
    blockReasons.push('UNSAVED_CHANGES');
  }
  if (!preconditions.userConfirmed) {
    blockReasons.push('USER_NOT_CONFIRMED');
  }

  return {
    canActivate: blockReasons.length === 0,
    blockReasons,
  };
}

/**
 * Safely activates a waiting Service Worker update:
 * 1. Blocks if no waiting worker, compile is in flight, or user has not confirmed.
 * 2. Flushes unsaved changes first (if `flushSave` is supplied) and aborts on failure.
 * 3. Posts `RESUMEFORGE_ACTIVATE_UPDATE` to the waiting worker without touching IndexedDB.
 */
export async function activateWaitingServiceWorker(
  preconditions: SafeUpdatePreconditions,
  deps: SafeUpdateActivationDeps,
): Promise<SafeUpdateActivationResult> {
  if (!preconditions.hasWaitingWorker || !deps.waitingWorker) {
    return {
      ok: false,
      activated: false,
      reason: 'NO_WAITING_WORKER',
      message: 'No waiting application update is ready to activate.',
    };
  }

  if (!preconditions.userConfirmed) {
    return {
      ok: false,
      activated: false,
      reason: 'USER_NOT_CONFIRMED',
      message: 'User confirmation is required before activating an application update.',
    };
  }

  if (preconditions.isCompiling) {
    return {
      ok: false,
      activated: false,
      reason: 'COMPILE_IN_FLIGHT',
      message: 'Cannot activate update while a PDF compilation is in flight.',
    };
  }

  let flushedSave = false;
  if (preconditions.hasUnsavedChanges) {
    if (!deps.flushSave) {
      return {
        ok: false,
        activated: false,
        reason: 'UNSAVED_CHANGES',
        message: 'Save pending resume edits before activating the update.',
      };
    }
    const saved = await deps.flushSave();
    if (!saved) {
      return {
        ok: false,
        activated: false,
        reason: 'SAVE_FLUSH_FAILED',
        message: 'Failed to save pending resume edits; update activation aborted to protect data.',
      };
    }
    flushedSave = true;
  }

  deps.waitingWorker.postMessage({ type: SW_ACTIVATE_UPDATE_MESSAGE_TYPE });
  return {
    ok: true,
    activated: true,
    flushedSave,
  };
}
