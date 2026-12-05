import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createId, isValidId } from '../core';
import { createDatabase, type ResumeForgeDatabase } from './db';
import { createResumeRepository } from './resumeRepository';
import { createVersionRepository } from './versionRepository';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepos() {
  const db = createDatabase({
    name: `resumeforge-versions-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return {
    db,
    resumes: createResumeRepository(db),
    versions: createVersionRepository(db),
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

describe('versionRepository', () => {
  it('creates immutable validated snapshots and lists them deterministically newest-first', async () => {
    const { resumes, versions } = createTestRepos();
    const created = await resumes.create({ title: 'Resume v1', summary: 'First version' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const snap1 = await versions.createSnapshot({
      resumeId: created.value.id,
      sourceMode: 'generated',
      label: 'Initial export',
    });
    expect(snap1.ok).toBe(true);
    if (!snap1.ok) return;

    expect(isValidId(snap1.value.id)).toBe(true);
    expect(snap1.value.resumeId).toBe(created.value.id);
    expect(snap1.value.revision).toBe(1);
    expect(snap1.value.document).toEqual(created.value);

    const updated = await resumes.update(created.value.id, 1, {
      title: 'Resume v2',
      summary: 'Second version',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    const snap2 = await versions.createSnapshot({
      resumeId: created.value.id,
      sourceMode: 'custom',
      artifactId: createId(),
      label: 'Custom TeX export',
    });
    expect(snap2.ok).toBe(true);
    if (!snap2.ok) return;

    const listed = await versions.listSnapshots(created.value.id);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;

    expect(listed.value).toHaveLength(2);
    expect(listed.value[0]?.id).toBe(snap2.value.id);
    expect(listed.value[1]?.id).toBe(snap1.value.id);
  });

  it('restoring a snapshot creates a new incremented revision and leaves all snapshots intact', async () => {
    const { resumes, versions } = createTestRepos();
    const rev1 = await resumes.create({
      title: 'Original Title',
      summary: 'Original summary',
      layout: { pageSize: 'A4' },
    });
    expect(rev1.ok).toBe(true);
    if (!rev1.ok) return;

    const snap1 = await versions.createSnapshot({
      resumeId: rev1.value.id,
      sourceMode: 'generated',
      label: 'Before rewrite',
    });
    expect(snap1.ok).toBe(true);
    if (!snap1.ok) return;

    const rev2 = await resumes.update(rev1.value.id, 1, {
      title: 'Rewritten Title',
      summary: 'Rewritten summary',
      layout: { pageSize: 'Letter' },
    });
    expect(rev2.ok).toBe(true);
    if (!rev2.ok) return;

    const snap2 = await versions.createSnapshot({
      resumeId: rev1.value.id,
      sourceMode: 'generated',
      label: 'After rewrite',
    });
    expect(snap2.ok).toBe(true);
    if (!snap2.ok) return;

    // Restore snap1 against current revision 2 -> must create revision 3
    const restored = await versions.restoreSnapshot(snap1.value.id, 2);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;

    expect(restored.value.id).toBe(rev1.value.id);
    expect(restored.value.revision).toBe(3);
    expect(restored.value.createdAt).toBe(rev1.value.createdAt);
    expect(restored.value.updatedAt >= rev2.value.updatedAt).toBe(true);
    expect(restored.value.title).toBe('Original Title');
    expect(restored.value.summary).toBe('Original summary');
    expect(restored.value.layout.pageSize).toBe('A4');

    // Verify persisted resume matches restored revision 3
    const persisted = await resumes.get(rev1.value.id);
    expect(persisted).toEqual(restored);

    // Verify BOTH previous snapshots remain completely intact and unchanged
    const fetchedSnap1 = await versions.getSnapshot(snap1.value.id);
    expect(fetchedSnap1).toEqual(snap1);
    const fetchedSnap2 = await versions.getSnapshot(snap2.value.id);
    expect(fetchedSnap2).toEqual(snap2);

    const allSnaps = await versions.listSnapshots(rev1.value.id);
    expect(allSnaps.ok).toBe(true);
    if (allSnaps.ok) {
      expect(allSnaps.value).toHaveLength(2);
    }
  });

  it('rejects stale expectedRevision during restore with conflict and currentRevision without mutating', async () => {
    const { resumes, versions } = createTestRepos();
    const rev1 = await resumes.create({ title: 'Rev 1' });
    expect(rev1.ok).toBe(true);
    if (!rev1.ok) return;

    const snap1 = await versions.createSnapshot({
      resumeId: rev1.value.id,
      sourceMode: 'generated',
    });
    expect(snap1.ok).toBe(true);
    if (!snap1.ok) return;

    const rev2 = await resumes.update(rev1.value.id, 1, { title: 'Rev 2' });
    expect(rev2.ok).toBe(true);
    if (!rev2.ok) return;

    const staleRestore = await versions.restoreSnapshot(snap1.value.id, 1);
    expect(staleRestore.ok).toBe(false);
    if (!staleRestore.ok) {
      expect(staleRestore.error.kind).toBe('conflict');
      if (staleRestore.error.kind === 'conflict') {
        expect(staleRestore.error.currentRevision).toBe(2);
      }
    }

    const unchanged = await resumes.get(rev1.value.id);
    expect(unchanged).toEqual(rev2);
  });

  it('returns typed not_found and invalid errors for missing IDs or invalid inputs', async () => {
    const { db, resumes, versions } = createTestRepos();

    const missingResumeSnap = await versions.createSnapshot({
      resumeId: createId(),
      sourceMode: 'generated',
    });
    expect(missingResumeSnap.ok).toBe(false);
    if (!missingResumeSnap.ok) {
      expect(missingResumeSnap.error.kind).toBe('not_found');
    }

    const missingSnap = await versions.getSnapshot(createId());
    expect(missingSnap.ok).toBe(false);
    if (!missingSnap.ok) {
      expect(missingSnap.error.kind).toBe('not_found');
    }

    const missingRestore = await versions.restoreSnapshot(createId(), 1);
    expect(missingRestore.ok).toBe(false);
    if (!missingRestore.ok) {
      expect(missingRestore.error.kind).toBe('not_found');
    }

    const created = await resumes.create({ title: 'Clean Resume' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const invalidLabel = await versions.createSnapshot({
      resumeId: created.value.id,
      sourceMode: 'generated',
      label: 'Bad\u0000Label',
    });
    expect(invalidLabel.ok).toBe(false);
    if (!invalidLabel.ok) {
      expect(invalidLabel.error.kind).toBe('invalid');
    }
    expect(await db.versions.count()).toBe(0);

    const invalidRev = await versions.restoreSnapshot(createId(), 0);
    expect(invalidRev.ok).toBe(false);
    if (!invalidRev.ok) {
      expect(invalidRev.error.kind).toBe('invalid');
    }
  });
});
