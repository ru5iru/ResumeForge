import { activateWaitingServiceWorker, type WaitingServiceWorkerLike } from './safeUpdateFlow';

/**
 * Tracks a new application version waiting behind the running one (RF-205). The banner only
 * offers the update; activation happens on an explicit click and only after pending edits are
 * saved and no PDF compile is running, so a deployment never interrupts editing.
 */
export type AppUpdateStatus = 'none' | 'available' | 'applying';

export interface AppUpdateSnapshot {
  readonly status: AppUpdateStatus;
  /** Plain-language reason the last apply attempt did not proceed, if any. */
  readonly message: string | null;
  /** True after the user chose "Later"; the update stays available from Settings-level code. */
  readonly dismissed: boolean;
}

/** What the running page knows about work that an update must not interrupt. */
export interface UpdateActivityProvider {
  readonly hasUnsavedChanges?: () => boolean;
  readonly isCompiling?: () => boolean;
  /** Saves pending edits; resolves `true` only when nothing is left unsaved. */
  readonly flushSave?: () => Promise<boolean>;
}

export interface WorkerLike extends WaitingServiceWorkerLike {
  readonly state?: string;
  addEventListener?(type: 'statechange', listener: () => void): void;
}

export interface UpdateRegistrationLike {
  readonly waiting?: WorkerLike | null;
  readonly installing?: WorkerLike | null;
  addEventListener?(type: 'updatefound', listener: () => void): void;
  update?(): Promise<unknown>;
}

export interface UpdateContainerLike {
  readonly controller?: unknown;
  addEventListener?(type: 'controllerchange', listener: () => void): void;
  removeEventListener?(type: 'controllerchange', listener: () => void): void;
}

export interface AppUpdateEnv {
  readonly container?: UpdateContainerLike | undefined;
  readonly reload: () => void;
  readonly setTimeoutFn: (fn: () => void, ms: number) => unknown;
  readonly clearTimeoutFn: (handle: unknown) => void;
  readonly activationTimeoutMs: number;
}

const INITIAL: AppUpdateSnapshot = { status: 'none', message: null, dismissed: false };

let snapshot: AppUpdateSnapshot = INITIAL;
let waitingWorker: WaitingServiceWorkerLike | null = null;
const listeners = new Set<() => void>();
const activities = new Map<string, UpdateActivityProvider>();
let env: AppUpdateEnv | null = null;

function defaultEnv(): AppUpdateEnv {
  return {
    container: typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined,
    reload: () => window.location.reload(),
    setTimeoutFn: (fn, ms) => setTimeout(fn, ms),
    clearTimeoutFn: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    activationTimeoutMs: 10_000,
  };
}

function publish(next: AppUpdateSnapshot): void {
  snapshot = next;
  for (const listener of [...listeners]) listener();
}

export function getAppUpdateSnapshot(): AppUpdateSnapshot {
  return snapshot;
}

export function subscribeAppUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Registers what the current screen is doing; returns an unregister function. */
export function registerUpdateActivity(key: string, provider: UpdateActivityProvider): () => void {
  activities.set(key, provider);
  return () => {
    if (activities.get(key) === provider) activities.delete(key);
  };
}

export function dismissAppUpdate(): void {
  if (snapshot.status === 'available') publish({ ...snapshot, dismissed: true, message: null });
}

export function resetAppUpdateStore(): void {
  waitingWorker = null;
  activities.clear();
  env = null;
  publish(INITIAL);
}

function markAvailable(worker: WaitingServiceWorkerLike): void {
  waitingWorker = worker;
  // A newly detected build re-shows the banner even if an older one was dismissed.
  if (snapshot.status !== 'applying') {
    publish({ status: 'available', message: null, dismissed: false });
  }
}

/**
 * Watches a registration for a worker that installs while another one controls the page.
 * The very first install (no controller yet) is not an update and must not show a banner.
 */
export function watchForAppUpdates(
  registration: UpdateRegistrationLike,
  overrides: Partial<AppUpdateEnv> = {},
): void {
  env = { ...defaultEnv(), ...overrides };
  const hasController = () => Boolean(env?.container?.controller);

  if (registration.waiting && hasController()) {
    markAvailable(registration.waiting);
  }

  registration.addEventListener?.('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener?.('statechange', () => {
      if (installing.state === 'installed' && hasController()) {
        markAvailable(registration.waiting ?? installing);
      }
    });
  });
}

/**
 * Asks the browser to look for a newer deployment. Failures (offline, server down) are normal
 * for a local-first app and are ignored; the next check retries.
 */
export function checkForAppUpdate(registration: UpdateRegistrationLike): void {
  void registration.update?.().catch(() => undefined);
}

export type ApplyAppUpdateResult =
  { readonly ok: true } | { readonly ok: false; readonly message: string };

function gatherActivity() {
  const all = [...activities.values()];
  return {
    hasUnsavedChanges: all.some((a) => a.hasUnsavedChanges?.() === true),
    isCompiling: all.some((a) => a.isCompiling?.() === true),
    flushSave: async () => {
      const results = await Promise.all(all.map((a) => a.flushSave?.() ?? Promise.resolve(true)));
      return results.every(Boolean);
    },
  };
}

/** Applies the waiting update after the user confirmed, then reloads once the new worker controls the page. */
export async function applyAppUpdate(): Promise<ApplyAppUpdateResult> {
  if (snapshot.status === 'applying') return { ok: true };
  const activeEnv = env ?? defaultEnv();
  const activity = gatherActivity();

  if (activity.isCompiling) {
    return fail('A PDF is being generated. Wait for it to finish, then update.');
  }

  publish({ ...snapshot, status: 'applying', message: null });

  // Listen before posting the message: the controller can change immediately after it.
  const container = activeEnv.container;
  const timer: { handle?: unknown } = {};
  let resolveChange: (changed: boolean) => void = () => undefined;
  const controllerChanged = new Promise<boolean>((resolve) => {
    resolveChange = resolve;
  });
  const onControllerChange = () => resolveChange(true);
  container?.addEventListener?.('controllerchange', onControllerChange);
  const cleanup = () => {
    activeEnv.clearTimeoutFn(timer.handle);
    container?.removeEventListener?.('controllerchange', onControllerChange);
  };

  const result = await activateWaitingServiceWorker(
    {
      hasWaitingWorker: waitingWorker !== null,
      hasUnsavedChanges: activity.hasUnsavedChanges,
      isCompiling: activity.isCompiling,
      userConfirmed: true,
    },
    { waitingWorker, flushSave: activity.flushSave },
  );

  if (!result.ok) {
    cleanup();
    return fail(
      result.reason === 'SAVE_FLUSH_FAILED' || result.reason === 'UNSAVED_CHANGES'
        ? 'Your latest edits could not be saved yet, so the update was not applied. Fix the save problem first.'
        : result.message,
    );
  }

  timer.handle = activeEnv.setTimeoutFn(() => resolveChange(false), activeEnv.activationTimeoutMs);
  if (await controllerChanged) {
    cleanup();
    activeEnv.reload();
    return { ok: true };
  }
  cleanup();
  return fail('The update did not start. Close other ResumeForge tabs and try again.');
}

function fail(message: string): ApplyAppUpdateResult {
  publish({ ...snapshot, status: 'available', message, dismissed: false });
  return { ok: false, message };
}
