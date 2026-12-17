import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId } from '../core';
import { createAutosaveService, type AutosaveState } from './autosaveService';
import { createDatabase, type ResumeForgeDatabase } from './db';
import { createResumeRepository, type UpdateResumePatch } from './resumeRepository';

const openDbs: ResumeForgeDatabase[] = [];

function createTestEnv() {
  const db = createDatabase({
    name: `resumeforge-autosave-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return { db, repo: createResumeRepository(db) };
}

afterEach(async () => {
  vi.useRealTimers();
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

describe('createAutosaveService', () => {
  it('makes a queued draft wait for a direct write instead of conflicting (RF-260)', async () => {
    const { repo } = createTestEnv();
    const created = await repo.create({ title: 'Base' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const service = createAutosaveService({
      resumeId: created.value.id,
      initialRevision: 1,
      debounceMs: 0,
      repository: repo,
    });

    const release = await service.hold();
    service.schedule({ summary: 'Typed during the direct save' });
    const queued = service.flush();
    const direct = await repo.update(created.value.id, 1, { title: 'Direct' });
    expect(direct.ok).toBe(true);
    if (direct.ok) service.syncRevision(direct.value.revision);
    release();

    expect((await queued)?.ok).toBe(true);
    const stored = await repo.get(created.value.id);
    expect(stored.ok && stored.value.title).toBe('Direct');
    expect(stored.ok && stored.value.summary).toBe('Typed during the direct save');
    service.dispose();
  });

  it('coalesces rapid edits and persists the final state with serialized revisions', async () => {
    const { repo } = createTestEnv();
    const created = await repo.create({ title: 'Initial', layout: { pageSize: 'A4' } });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updateSpy = vi.spyOn(repo, 'update');
    const service = createAutosaveService({
      resumeId: created.value.id,
      initialRevision: 1,
      debounceMs: 40,
      repository: repo,
    });

    service.schedule({ title: 'Edit 1' });
    service.schedule({ title: 'Edit 2', layout: { pageSize: 'Letter' } });
    service.schedule({ title: 'Edit 3', summary: 'Final summary' });

    expect(service.getState().status).toBe('dirty');
    expect(service.getState().hasPendingChanges).toBe(true);

    const flushed = await service.flush();
    expect(flushed?.ok).toBe(true);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    const persisted = await repo.get(created.value.id);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.revision).toBe(2);
      expect(persisted.value.title).toBe('Edit 3');
      expect(persisted.value.summary).toBe('Final summary');
      expect(persisted.value.layout.pageSize).toBe('Letter');
    }

    expect(service.getState().status).toBe('saved');
    expect(service.getState().revision).toBe(2);
    expect(service.getState().hasPendingChanges).toBe(false);
    service.dispose();
  });

  it('serializes edits arriving while a previous save is still in flight without revision conflicts', async () => {
    const { repo } = createTestEnv();
    const created = await repo.create({ title: 'Base' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let releaseFirstSave!: () => void;
    const firstSaveGate = new Promise<void>((resolve) => {
      releaseFirstSave = resolve;
    });

    let callCount = 0;
    const serializedRepo = {
      async update(id: string, expectedRevision: number, patch: UpdateResumePatch) {
        callCount += 1;
        if (callCount === 1) {
          await firstSaveGate;
        }
        return repo.update(id, expectedRevision, patch);
      },
    };

    const service = createAutosaveService({
      resumeId: created.value.id,
      initialRevision: 1,
      debounceMs: 10,
      repository: serializedRepo,
    });

    service.schedule({ title: 'First In-Flight' });
    const firstFlushPromise = service.flush();

    // Schedule another edit while the first save is still awaiting IndexedDB
    service.schedule({ title: 'Second Queued' });
    releaseFirstSave();

    const finalResult = await firstFlushPromise;
    expect(finalResult?.ok).toBe(true);
    expect(callCount).toBe(2);

    const persisted = await repo.get(created.value.id);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.revision).toBe(3);
      expect(persisted.value.title).toBe('Second Queued');
    }
    service.dispose();
  });

  it('surfaces typed save failures visibly and retains unsaved changes for retry', async () => {
    const { repo } = createTestEnv();
    const created = await repo.create({ title: 'Base' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Simulate another tab advancing the revision to 2
    await repo.update(created.value.id, 1, { title: 'Other Tab Edit' });

    const observedStates: AutosaveState[] = [];
    const service = createAutosaveService({
      resumeId: created.value.id,
      initialRevision: 1,
      debounceMs: 20,
      repository: repo,
      onStateChange: (state) => observedStates.push(state),
    });

    service.schedule({ title: 'Local Unsaved Edit' });
    const failed = await service.flush();

    expect(failed?.ok).toBe(false);
    expect(service.getState().status).toBe('error');
    expect(service.getState().error?.kind).toBe('conflict');
    expect(service.getState().hasPendingChanges).toBe(true);
    expect(observedStates.some((s) => s.status === 'error' && s.error?.kind === 'conflict')).toBe(
      true,
    );

    // Syncing revision allows retrying flush without losing the queued edit
    service.syncRevision(2);
    const retried = await service.flush();
    expect(retried?.ok).toBe(true);
    expect(service.getState().revision).toBe(3);
    expect(service.getState().status).toBe('saved');
    service.dispose();
  });

  it('flushes pending edits on navigation events (pagehide and beforeunload) and cleans up listeners', async () => {
    const { repo } = createTestEnv();
    const created = await repo.create({ title: 'Before Nav' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
    const mockWindow = {
      addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        const set = listeners.get(type) ?? new Set();
        set.add(listener);
        listeners.set(type, set);
      },
      removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        listeners.get(type)?.delete(listener);
      },
    };

    const service = createAutosaveService({
      resumeId: created.value.id,
      initialRevision: 1,
      debounceMs: 60_000,
      repository: repo,
    });

    const detach = service.attachNavigationFlush(mockWindow);
    service.schedule({ title: 'Saved On PageHide' });

    // Dispatch beforeunload -> should call preventDefault and trigger flush
    const beforeUnloadEvent = { preventDefault: vi.fn() } as unknown as Event;
    for (const listener of listeners.get('beforeunload') ?? []) {
      if (typeof listener === 'function') {
        listener(beforeUnloadEvent);
      }
    }
    expect(beforeUnloadEvent.preventDefault).toHaveBeenCalledTimes(1);

    // Wait for triggered flush to settle
    await service.flush();

    const persisted = await repo.get(created.value.id);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.title).toBe('Saved On PageHide');
      expect(persisted.value.revision).toBe(2);
    }

    detach();
    expect(listeners.get('pagehide')?.size ?? 0).toBe(0);
    expect(listeners.get('beforeunload')?.size ?? 0).toBe(0);
    service.dispose();
  });
});
