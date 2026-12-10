import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createId } from '../core';
import { createDatabase, type ResumeForgeDatabase } from '../storage/db';
import { createResumeRepository } from '../storage/resumeRepository';
import {
  activateWaitingServiceWorker,
  evaluateSafeUpdateReadiness,
  SW_ACTIVATE_UPDATE_MESSAGE_TYPE,
} from './safeUpdateFlow';

const openDbs: ResumeForgeDatabase[] = [];

afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

describe('safeUpdateFlow (RF-141)', () => {
  it('blocks activation during in-flight compilation, unconfirmed state, or failed save flush', async () => {
    const posted: unknown[] = [];
    const waitingWorker = {
      postMessage: (msg: unknown) => posted.push(msg),
    };

    const readiness = evaluateSafeUpdateReadiness({
      hasWaitingWorker: true,
      hasUnsavedChanges: true,
      isCompiling: true,
      userConfirmed: false,
    });
    expect(readiness.canActivate).toBe(false);
    expect(readiness.blockReasons).toEqual([
      'COMPILE_IN_FLIGHT',
      'UNSAVED_CHANGES',
      'USER_NOT_CONFIRMED',
    ]);

    const duringCompile = await activateWaitingServiceWorker(
      {
        hasWaitingWorker: true,
        hasUnsavedChanges: false,
        isCompiling: true,
        userConfirmed: true,
      },
      { waitingWorker },
    );
    expect(duringCompile.ok).toBe(false);
    if (!duringCompile.ok) expect(duringCompile.reason).toBe('COMPILE_IN_FLIGHT');
    expect(posted).toHaveLength(0);

    const failedFlush = await activateWaitingServiceWorker(
      {
        hasWaitingWorker: true,
        hasUnsavedChanges: true,
        isCompiling: false,
        userConfirmed: true,
      },
      { waitingWorker, flushSave: async () => false },
    );
    expect(failedFlush.ok).toBe(false);
    if (!failedFlush.ok) expect(failedFlush.reason).toBe('SAVE_FLUSH_FAILED');
    expect(posted).toHaveLength(0);
  });

  it('flushes pending save, activates waiting worker, and preserves IndexedDB records intact', async () => {
    const db = createDatabase({
      name: `resumeforge-update-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    openDbs.push(db);
    const resumes = createResumeRepository(db);
    const created = await resumes.create({ title: 'Preserved Across Update' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const posted: unknown[] = [];
    const waitingWorker = {
      postMessage: (msg: unknown) => posted.push(msg),
    };

    const result = await activateWaitingServiceWorker(
      {
        hasWaitingWorker: true,
        hasUnsavedChanges: true,
        isCompiling: false,
        userConfirmed: true,
      },
      {
        waitingWorker,
        flushSave: async () => true,
      },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.activated).toBe(true);
      expect(result.flushedSave).toBe(true);
    }
    expect(posted).toEqual([{ type: SW_ACTIVATE_UPDATE_MESSAGE_TYPE }]);

    // IndexedDB data remains completely intact after update activation
    const reloaded = await resumes.get(created.value.id);
    expect(reloaded.ok && reloaded.value.title).toBe('Preserved Across Update');
  });
});
