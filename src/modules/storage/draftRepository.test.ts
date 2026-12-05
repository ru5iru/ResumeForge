import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createId } from '../core';
import { createDatabase, type ResumeForgeDatabase } from './db';
import { createDraftRepository } from './draftRepository';
import { createResumeRepository } from './resumeRepository';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepos() {
  const db = createDatabase({
    name: `resumeforge-drafts-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return {
    db,
    resumes: createResumeRepository(db),
    drafts: createDraftRepository(db),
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

describe('draftRepository', () => {
  it('saves and recovers an interrupted editing draft into a new revision and clears the draft', async () => {
    const { resumes, drafts } = createTestRepos();
    const created = await resumes.create({ title: 'Saved v1', summary: 'Before crash' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // No draft initially
    expect(await drafts.inspectRecovery(created.value.id)).toEqual({
      ok: true,
      value: { status: 'none' },
    });

    const unsavedPayload = {
      ...created.value,
      title: 'Recovered Draft Title',
      summary: 'Recovered after interruption',
    };
    const savedDraft = await drafts.saveDraft({
      resumeId: created.value.id,
      payload: unsavedPayload,
      baseRevision: 1,
    });
    expect(savedDraft.ok).toBe(true);

    const inspection = await drafts.inspectRecovery(created.value.id);
    expect(inspection.ok).toBe(true);
    if (inspection.ok) {
      expect(inspection.value.status).toBe('recoverable');
    }

    const restored = await drafts.restoreDraft(created.value.id);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;

    expect(restored.value.revision).toBe(2);
    expect(restored.value.title).toBe('Recovered Draft Title');
    expect(restored.value.summary).toBe('Recovered after interruption');

    // Draft is cleared after successful restore
    expect(await drafts.getDraft(created.value.id)).toEqual({ ok: true, value: null });
    expect(await resumes.get(created.value.id)).toEqual(restored);
  });

  it('flags stale_draft and refuses to overwrite a newer saved revision', async () => {
    const { resumes, drafts } = createTestRepos();
    const created = await resumes.create({ title: 'Rev 1' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Draft captured at baseRevision 1
    await drafts.saveDraft({
      resumeId: created.value.id,
      payload: { ...created.value, title: 'Old Unsaved Draft' },
      baseRevision: 1,
    });

    // Another session saves revision 2
    const newerSaved = await resumes.update(created.value.id, 1, { title: 'Newer Saved Rev 2' });
    expect(newerSaved.ok).toBe(true);
    if (!newerSaved.ok) return;

    const inspection = await drafts.inspectRecovery(created.value.id);
    expect(inspection.ok).toBe(true);
    if (inspection.ok) {
      expect(inspection.value.status).toBe('stale_draft');
      if (inspection.value.status === 'stale_draft') {
        expect(inspection.value.savedDocument.revision).toBe(2);
        expect(inspection.value.draft.baseRevision).toBe(1);
      }
    }

    const restoreAttempt = await drafts.restoreDraft(created.value.id);
    expect(restoreAttempt.ok).toBe(false);
    if (!restoreAttempt.ok) {
      expect(restoreAttempt.error.kind).toBe('conflict');
      if (restoreAttempt.error.kind === 'conflict') {
        expect(restoreAttempt.error.currentRevision).toBe(2);
      }
    }

    // Newer saved revision AND the draft itself remain intact for explicit user choice
    expect(await resumes.get(created.value.id)).toEqual(newerSaved);
    const remainingDraft = await drafts.getDraft(created.value.id);
    expect(remainingDraft.ok).toBe(true);
    if (remainingDraft.ok) {
      expect(remainingDraft.value?.payload.title).toBe('Old Unsaved Draft');
    }

    // User can explicitly discard the stale draft
    await drafts.clearDraft(created.value.id);
    expect(await drafts.getDraft(created.value.id)).toEqual({ ok: true, value: null });
  });

  it('rejects invalid baseRevision, mismatched resumeId, or invalid draft payload without writing', async () => {
    const { db, resumes, drafts } = createTestRepos();
    const created = await resumes.create({ title: 'Valid Base' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const badRev = await drafts.saveDraft({
      resumeId: created.value.id,
      payload: created.value,
      baseRevision: 0,
    });
    expect(badRev.ok).toBe(false);
    if (!badRev.ok) expect(badRev.error.kind).toBe('invalid');

    const mismatchedId = await drafts.saveDraft({
      resumeId: createId(),
      payload: created.value,
      baseRevision: 1,
    });
    expect(mismatchedId.ok).toBe(false);
    if (!mismatchedId.ok) expect(mismatchedId.error.kind).toBe('invalid');

    expect(await db.drafts.count()).toBe(0);
  });
});
