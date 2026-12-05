import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId } from '../../modules/core';
import {
  resolveConflictByDuplicate,
  resolveConflictByReload,
} from '../../modules/storage/conflictResolution';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createDraftRepository } from '../../modules/storage/draftRepository';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { ConflictResolutionDialog } from './ConflictResolutionDialog';

const openDbs: ResumeForgeDatabase[] = [];

function createTestEnv() {
  const db = createDatabase({
    name: `resumeforge-conflict-${createId()}`,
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

describe('ConflictResolutionDialog and two-tab conflict resolution', () => {
  it('renders accessible conflict revision details and non-destructive duplicate/reload choices', () => {
    const html = renderToStaticMarkup(
      <ConflictResolutionDialog
        open
        resumeTitle="Platform Engineer"
        localRevision={1}
        currentRevision={2}
        onReloadLatest={vi.fn()}
        onSaveAsDuplicate={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(html).toContain('Resume changed in another tab');
    expect(html).toContain(
      'This tab was editing revision 1, but revision 2 is already saved in local storage.',
    );
    expect(html).toContain('Save my edits as a copy');
    expect(html).toContain('Reload latest version');
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain('aria-describedby=');
    expect(html).not.toContain('role="alert"');
  });

  it('renders accessible alert banner on error and disables both actions while busy', () => {
    const html = renderToStaticMarkup(
      <ConflictResolutionDialog
        open
        resumeTitle="Platform Engineer"
        localRevision={1}
        currentRevision={3}
        busyAction="duplicate"
        errorMessage="Storage quota exceeded."
        onReloadLatest={vi.fn()}
        onSaveAsDuplicate={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('Storage quota exceeded.');
    expect(html).toContain('Saving copy…');
    expect(html).toContain('disabled=""');
  });

  it('preserves both tabs work via resolveConflictByDuplicate and reloads latest via resolveConflictByReload', async () => {
    const { resumes, drafts } = createTestEnv();
    const created = await resumes.create({ title: 'Shared Resume', summary: 'Base' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Tab A saves revision 2
    const tabASaved = await resumes.update(created.value.id, 1, {
      title: 'Shared Resume',
      summary: 'Tab A newer edit',
    });
    expect(tabASaved.ok).toBe(true);
    if (!tabASaved.ok) return;

    // Tab B still holds revision 1 and attempts save -> conflict
    const tabBLocalDoc = { ...created.value, summary: 'Tab B unsaved edit' };
    await drafts.saveDraft({
      resumeId: created.value.id,
      payload: tabBLocalDoc,
      baseRevision: 1,
    });
    const tabBAttempt = await resumes.update(created.value.id, 1, {
      summary: 'Tab B unsaved edit',
    });
    expect(tabBAttempt.ok).toBe(false);
    if (!tabBAttempt.ok) {
      expect(tabBAttempt.error.kind).toBe('conflict');
    }

    // Choice 1: Tab B saves its unsaved edits as a separate conflict copy -> zero data loss
    const duplicated = await resolveConflictByDuplicate(tabBLocalDoc, { resumes, drafts });
    expect(duplicated.ok).toBe(true);
    if (!duplicated.ok) return;

    expect(duplicated.value.id).not.toBe(created.value.id);
    expect(duplicated.value.title).toBe('Shared Resume (Conflict Copy)');
    expect(duplicated.value.summary).toBe('Tab B unsaved edit');
    expect(duplicated.value.revision).toBe(1);

    // Tab A's revision 2 remains completely intact and Tab B's stale draft is cleared
    expect(await resumes.get(created.value.id)).toEqual(tabASaved);
    expect(await drafts.getDraft(created.value.id)).toEqual({ ok: true, value: null });

    // Choice 2: Reload latest returns Tab A's revision 2 and clears any stale draft
    await drafts.saveDraft({
      resumeId: created.value.id,
      payload: tabBLocalDoc,
      baseRevision: 1,
    });
    const reloaded = await resolveConflictByReload(created.value.id, { resumes, drafts });
    expect(reloaded).toEqual(tabASaved);
    expect(await drafts.getDraft(created.value.id)).toEqual({ ok: true, value: null });
  });
});
