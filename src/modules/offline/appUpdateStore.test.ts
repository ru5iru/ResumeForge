import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyAppUpdate,
  checkForAppUpdate,
  dismissAppUpdate,
  getAppUpdateSnapshot,
  registerUpdateActivity,
  resetAppUpdateStore,
  watchForAppUpdates,
  type AppUpdateEnv,
  type UpdateRegistrationLike,
  type WorkerLike,
} from './appUpdateStore';

type Listener = () => void;

function createContainer(controller: unknown = {}) {
  const listeners = new Set<Listener>();
  return {
    controller,
    addEventListener: (_t: 'controllerchange', l: Listener) => void listeners.add(l),
    removeEventListener: (_t: 'controllerchange', l: Listener) => void listeners.delete(l),
    fire: () => [...listeners].forEach((l) => l()),
    count: () => listeners.size,
  };
}

function createWorker(onMessage?: () => void): WorkerLike & { posted: unknown[] } {
  const posted: unknown[] = [];
  return {
    posted,
    postMessage: (m) => {
      posted.push(m);
      onMessage?.();
    },
  };
}

function env(container: ReturnType<typeof createContainer>, overrides: Partial<AppUpdateEnv> = {}) {
  return {
    container,
    reload: vi.fn(),
    setTimeoutFn: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeoutFn: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>),
    activationTimeoutMs: 50,
    ...overrides,
  } satisfies Partial<AppUpdateEnv>;
}

afterEach(() => resetAppUpdateStore());

describe('appUpdateStore (RF-205)', () => {
  it('shows an update only when a worker waits behind an existing controller', () => {
    const container = createContainer();
    watchForAppUpdates({ waiting: createWorker() }, env(container));
    expect(getAppUpdateSnapshot().status).toBe('available');
  });

  it('does not treat the first install (no controller) as an update', () => {
    const container = createContainer(null);
    watchForAppUpdates({ waiting: createWorker() }, env(container));
    expect(getAppUpdateSnapshot().status).toBe('none');
  });

  it('detects an update that installs while the page is open', () => {
    const container = createContainer();
    const worker: WorkerLike & { state: string } & { fire?: Listener } = {
      state: 'installing',
      postMessage: () => undefined,
      addEventListener: (_t, l) => {
        worker.fire = l;
      },
    };
    let found: Listener = () => undefined;
    const registration: { waiting: WorkerLike | null; installing: WorkerLike } & Pick<
      UpdateRegistrationLike,
      'addEventListener'
    > = {
      waiting: null,
      installing: worker,
      addEventListener: (_t, l) => {
        found = l;
      },
    };
    watchForAppUpdates(registration, env(container));
    found();
    worker.state = 'installing';
    worker.fire?.();
    expect(getAppUpdateSnapshot().status).toBe('none');
    worker.state = 'installed';
    registration.waiting = worker;
    worker.fire?.();
    expect(getAppUpdateSnapshot().status).toBe('available');
  });

  it('lets the user postpone with Later and shows the banner again for a newer build', () => {
    const container = createContainer();
    const reg: UpdateRegistrationLike = { waiting: createWorker() };
    watchForAppUpdates(reg, env(container));
    dismissAppUpdate();
    expect(getAppUpdateSnapshot().dismissed).toBe(true);
    watchForAppUpdates(reg, env(container));
    expect(getAppUpdateSnapshot().dismissed).toBe(false);
  });

  it('saves pending edits before activating, then reloads after the controller changes', async () => {
    const container = createContainer();
    const order: string[] = [];
    const worker = createWorker(() => {
      order.push('post');
      queueMicrotask(() => container.fire());
    });
    const e = env(container);
    watchForAppUpdates({ waiting: worker }, e);
    registerUpdateActivity('editor', {
      hasUnsavedChanges: () => true,
      flushSave: async () => {
        order.push('flush');
        return true;
      },
    });
    const result = await applyAppUpdate();
    expect(result).toEqual({ ok: true });
    expect(order).toEqual(['flush', 'post']);
    expect(e.reload).toHaveBeenCalledTimes(1);
    expect(container.count()).toBe(0);
  });

  it('does not activate or reload while a PDF compile is running', async () => {
    const container = createContainer();
    const worker = createWorker();
    const e = env(container);
    watchForAppUpdates({ waiting: worker }, e);
    registerUpdateActivity('preview', { isCompiling: () => true });
    const result = await applyAppUpdate();
    expect(result.ok).toBe(false);
    expect(worker.posted).toHaveLength(0);
    expect(e.reload).not.toHaveBeenCalled();
    expect(getAppUpdateSnapshot().status).toBe('available');
    expect(getAppUpdateSnapshot().message).toMatch(/PDF is being generated/);
  });

  it('aborts and keeps data when the save cannot complete', async () => {
    const container = createContainer();
    const worker = createWorker();
    const e = env(container);
    watchForAppUpdates({ waiting: worker }, e);
    registerUpdateActivity('editor', {
      hasUnsavedChanges: () => true,
      flushSave: async () => false,
    });
    const result = await applyAppUpdate();
    expect(result.ok).toBe(false);
    expect(worker.posted).toHaveLength(0);
    expect(e.reload).not.toHaveBeenCalled();
    expect(getAppUpdateSnapshot().message).toMatch(/could not be saved/);
    expect(container.count()).toBe(0);
  });

  it('reports a stuck activation instead of reloading, and can be retried', async () => {
    const container = createContainer();
    const worker = createWorker();
    const e = env(container);
    watchForAppUpdates({ waiting: worker }, e);
    const result = await applyAppUpdate();
    expect(result.ok).toBe(false);
    expect(e.reload).not.toHaveBeenCalled();
    expect(getAppUpdateSnapshot().status).toBe('available');
    expect(getAppUpdateSnapshot().message).toMatch(/did not start/);
  });

  it('refuses to apply when no update is waiting', async () => {
    const container = createContainer();
    const result = await applyAppUpdate();
    expect(result.ok).toBe(false);
    expect(container.count()).toBe(0);
  });

  it('swallows update-check failures while offline', async () => {
    const update = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    checkForAppUpdate({ update });
    await Promise.resolve();
    expect(update).toHaveBeenCalled();
  });
});
