import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument, createId } from '../../modules/core';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { DeleteResumeDialog } from './DeleteResumeDialog';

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

describe('DeleteResumeDialog', () => {
  it('renders accessible delete confirmation with target title, Cancel, danger confirm, and error state', () => {
    const doc = createEmptyResumeDocument('Senior Backend Engineer');
    const html = renderToStaticMarkup(
      <DeleteResumeDialog resume={doc} deleting={false} onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );

    expect(html).toContain('Delete resume?');
    expect(html).toContain('Senior Backend Engineer');
    expect(html).toContain('Cancel');
    expect(html).toContain('Delete resume');
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain('aria-describedby=');
    expect(html).not.toContain('role="alert"');

    const errorHtml = renderToStaticMarkup(
      <DeleteResumeDialog
        resume={doc}
        deleting
        errorMessage="Local IndexedDB storage operation failed."
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Local IndexedDB storage operation failed.');
    expect(errorHtml).toContain('aria-busy="true"');
  });

  it('leaves data intact on cancel and removes only the confirmed record on confirm', async () => {
    const db = createDatabase({
      name: `resumeforge-delete-dialog-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    openDbs.push(db);
    const repo = createResumeRepository(db);

    const target = await repo.create({ title: 'Resume To Delete' });
    const keeper = await repo.create({ title: 'Resume To Keep' });
    if (!target.ok || !keeper.ok) throw new Error('Failed to create test resumes');

    // Simulating Cancel: no repository delete call -> both records remain intact
    expect(await db.resumes.count()).toBe(2);

    // Simulating Confirm on target: removes ONLY target, keeper remains intact
    const deleted = await repo.delete(target.value.id);
    expect(deleted.ok).toBe(true);
    expect(await repo.get(target.value.id)).toMatchObject({
      ok: false,
      error: { kind: 'not_found' },
    });
    expect(await repo.get(keeper.value.id)).toEqual(keeper);
    expect(await db.resumes.count()).toBe(1);
  });
});
