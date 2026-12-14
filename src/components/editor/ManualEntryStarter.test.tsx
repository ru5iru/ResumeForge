import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId, parseResumeDocument } from '../../modules/core';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { ManualEntryStarter } from './ManualEntryStarter';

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

describe('ManualEntryStarter (blank manual editor path)', () => {
  it('renders blank manual start path without requiring parser or AI', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ManualEntryStarter
          document={null}
          onCreateBlank={vi.fn()}
          onChangeDocument={vi.fn()}
          onSaveDocument={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('Manual resume editor');
    expect(html).toContain('No text import, parser, or AI is required.');
    expect(html).toContain('Start blank resume manually');
    expect(html).toContain('Back to Dashboard');
  });

  it('renders a clear not-found screen with Back to dashboard for an unknown resume ID', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ManualEntryStarter
          resumeId="missing-resume-id"
          document={null}
          onCreateBlank={vi.fn()}
          onChangeDocument={vi.fn()}
          onSaveDocument={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(html).toContain('Resume not found');
    expect(html).toContain('Back to dashboard');
    expect(html).not.toContain('Start blank resume manually');
  });

  it('creates and saves a manual resume using the exact canonical v1 schema', async () => {
    const db = createDatabase({
      name: `resumeforge-manual-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    openDbs.push(db);
    const repo = createResumeRepository(db);

    const blank = await repo.create();
    expect(blank.ok).toBe(true);
    if (!blank.ok) return;

    const updated = await repo.update(blank.value.id, 1, {
      title: 'Manual Staff Engineer',
      contact: { fullName: 'Alex Example', email: 'alex@example.invalid', links: [] },
      summary: 'Authored directly in the manual editor.',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    // Confirm canonical v1 schema validation passes identically
    expect(parseResumeDocument(updated.value).ok).toBe(true);

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ManualEntryStarter
          resumeId={updated.value.id}
          document={updated.value}
          statusMessage="Saved revision 2"
          onCreateBlank={vi.fn()}
          onChangeDocument={vi.fn()}
          onSaveDocument={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(html).not.toMatch(/Schema v\d|Revision \d/);
    expect(html).toContain('Manual Staff Engineer');
    expect(html).toContain('Alex Example');
    expect(html).toContain('Saved revision 2');
  });
});
