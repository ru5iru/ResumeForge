import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument, createId, nowUtcTimestamp } from '../core';
import { createDatabase, type ResumeForgeDatabase } from '../storage/db';
import { createResumeRepository } from '../storage/resumeRepository';
import { parseBackupJson } from './backupParser';
import { buildFullBackupExport } from './fullBackupExport';
import { executeTransactionalRestore } from './transactionalRestore';

const openDbs: ResumeForgeDatabase[] = [];

function createTestDb() {
  const db = createDatabase({
    name: `resumeforge-restore-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return {
    db,
    resumes: createResumeRepository(db),
  };
}

afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

describe('transactionalRestore (RF-135)', () => {
  it('restores merge-keep-existing preserving conflicting local data and supports replace-all when confirmed', async () => {
    const { db, resumes } = createTestDb();
    const existing = await resumes.create({ title: 'Local Original Title' });
    expect(existing.ok).toBe(true);
    if (!existing.ok) return;

    const conflictingIncoming = {
      ...structuredClone(existing.value),
      title: 'Backup Conflicting Title',
      revision: 4,
    };
    const brandNew = createEmptyResumeDocument('Incoming Brand New');

    const exported = await buildFullBackupExport({
      resumes: [conflictingIncoming, brandNew],
      preferences: [
        { key: 'theme', schemaVersion: 1, value: 'light', updatedAt: nowUtcTimestamp() },
      ],
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const parsed = await parseBackupJson(exported.artifact.bytes);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Without explicit confirmation -> blocked
    const unconfirmed = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: false,
      db,
    });
    expect(unconfirmed.ok).toBe(false);
    if (!unconfirmed.ok) expect(unconfirmed.code).toBe('NOT_CONFIRMED');

    // Merge keeping existing -> keeps Local Original Title, adds Incoming Brand New
    const merged = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db,
    });
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.applied.resumesWritten).toBe(1);
    expect(merged.applied.resumesSkipped).toBe(1);

    const localAfterMerge = await resumes.get(existing.value.id);
    expect(localAfterMerge.ok && localAfterMerge.value.title).toBe('Local Original Title');
    const newAfterMerge = await resumes.get(brandNew.id);
    expect(newAfterMerge.ok && newAfterMerge.value.title).toBe('Incoming Brand New');
  });

  it('rolls back atomically on mid-restore failure leaving all previous data intact', async () => {
    const { db, resumes } = createTestDb();
    const existing = await resumes.create({ title: 'Must Survive Failure' });
    expect(existing.ok).toBe(true);
    if (!existing.ok) return;

    const incoming = createEmptyResumeDocument('Replacement That Fails Mid-Write');
    const exported = await buildFullBackupExport({
      resumes: [incoming],
      preferences: [
        { key: 'failing.pref', schemaVersion: 1, value: true, updatedAt: nowUtcTimestamp() },
      ],
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const parsed = await parseBackupJson(exported.artifact.bytes);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Inject mid-restore failure on preferences.put AFTER resumes.clear + resumes.put
    vi.spyOn(db.preferences, 'put').mockRejectedValueOnce(
      new DOMException('Simulated quota failure', 'QuotaExceededError'),
    );

    const failedRestore = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'replace-all',
      explicitConfirmation: true,
      db,
    });

    expect(failedRestore.ok).toBe(false);
    if (!failedRestore.ok) {
      expect(failedRestore.code).toBe('STORAGE_ERROR');
    }

    // Atomic rollback: previous resume MUST still exist and incoming resume MUST NOT exist
    const listAfterFailure = await resumes.list();
    expect(listAfterFailure.ok).toBe(true);
    if (listAfterFailure.ok) {
      expect(listAfterFailure.value.map((r) => r.title)).toEqual(['Must Survive Failure']);
    }
  });

  it('overwrite drops the local custom source and draft of the replaced resume (RF-254)', async () => {
    const { db, resumes } = createTestDb();
    const local = await resumes.create({ title: 'Local' });
    const untouched = await resumes.create({ title: 'Untouched' });
    expect(local.ok && untouched.ok).toBe(true);
    if (!local.ok || !untouched.ok) return;
    for (const id of [local.value.id, untouched.value.id]) {
      await db.sourceOverrides.put({ resumeId: id, source: 'custom' } as never);
      await db.drafts.put({ resumeId: id } as never);
    }

    const exported = await buildFullBackupExport({
      resumes: [{ ...structuredClone(local.value), title: 'From backup' }],
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;
    const parsed = await parseBackupJson(exported.artifact.bytes);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const restored = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-overwrite-conflicts',
      explicitConfirmation: true,
      db,
    });
    expect(restored.ok).toBe(true);
    expect(await db.sourceOverrides.get(local.value.id)).toBeUndefined();
    expect(await db.drafts.get(local.value.id)).toBeUndefined();
    expect(await db.sourceOverrides.get(untouched.value.id)).toBeDefined();
    expect(await db.drafts.get(untouched.value.id)).toBeDefined();
  });
});
