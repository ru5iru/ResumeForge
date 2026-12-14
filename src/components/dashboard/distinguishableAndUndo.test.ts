import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { createDatabase } from '../../modules/storage/db';
import {
  captureResumeBundle,
  createResumeRepository,
  pickUniqueDefaultTitle,
  restoreResumeBundle,
} from '../../modules/storage/resumeRepository';
import { createVersionRepository } from '../../modules/storage/versionRepository';
import { getResumeCardPreview } from './resumeListModel';

describe('RF-220: unique default titles, card preview, and undo-delete bundle restore', () => {
  it('generates sequential unique default titles without collisions', () => {
    expect(pickUniqueDefaultTitle([])).toBe('Untitled Resume');
    expect(pickUniqueDefaultTitle(['Untitled Resume'])).toBe('Untitled Resume 2');
    expect(pickUniqueDefaultTitle(['Untitled Resume', 'Untitled Resume 2'])).toBe(
      'Untitled Resume 3',
    );
    expect(pickUniqueDefaultTitle(['untitled resume', 'UNTITLED RESUME 2'])).toBe(
      'Untitled Resume 3',
    );
  });

  it('builds a concise card preview from name, summary, or first experience role', () => {
    const blank = createEmptyResumeDocument('Blank');
    expect(getResumeCardPreview(blank)).toBe('No details added yet');

    const withNameAndSummary = {
      ...blank,
      contact: { ...blank.contact, fullName: 'Ada Lovelace' },
      summary: 'Principal systems engineer.\nSecond line ignored.',
    };
    expect(getResumeCardPreview(withNameAndSummary)).toBe(
      'Ada Lovelace — Principal systems engineer.',
    );
  });

  it('assigns unique default titles on repeated blank creates and restores deleted resume with versions and drafts', async () => {
    const db = createDatabase({
      name: `rf220-test-${Date.now()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const repo = createResumeRepository(db);
    const versions = createVersionRepository(db);
    try {
      const r1 = await repo.create({});
      const r2 = await repo.create({});
      const r3 = await repo.create({});
      expect(r1.ok && r2.ok && r3.ok).toBe(true);
      if (!r1.ok || !r2.ok || !r3.ok) return;
      expect([r1.value.title, r2.value.title, r3.value.title]).toEqual([
        'Untitled Resume',
        'Untitled Resume 2',
        'Untitled Resume 3',
      ]);

      // Attach a version snapshot and a draft to r2
      const snap = await versions.createSnapshot({
        resumeId: r2.value.id,
        sourceMode: 'generated',
        label: 'Before delete',
      });
      expect(snap.ok).toBe(true);
      await db.drafts.put({
        resumeId: r2.value.id,
        baseRevision: r2.value.revision,
        payload: r2.value,
        updatedAt: '2026-12-14T00:00:00.000Z',
      });

      const bundle = await captureResumeBundle(r2.value.id, db);
      expect(bundle.ok).toBe(true);
      if (!bundle.ok) return;

      const deleted = await repo.delete(r2.value.id);
      expect(deleted.ok).toBe(true);
      expect((await repo.get(r2.value.id)).ok).toBe(false);

      const restored = await restoreResumeBundle(bundle.value, db);
      expect(restored.ok).toBe(true);
      expect((await repo.get(r2.value.id)).ok).toBe(true);
      const restoredVersions = await versions.listSnapshots(r2.value.id);
      expect(restoredVersions.ok).toBe(true);
      if (restoredVersions.ok) {
        expect(restoredVersions.value).toHaveLength(1);
        expect(restoredVersions.value[0]?.label).toBe('Before delete');
      }
      expect(await db.drafts.get(r2.value.id)).toBeDefined();
    } finally {
      await db.delete();
    }
  });
});
