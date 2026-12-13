import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument, createId } from '../../modules/core';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { ResumeList } from './ResumeList';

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

function renderList(element: React.ReactElement): string {
  return renderToStaticMarkup(<MemoryRouter>{element}</MemoryRouter>);
}

describe('ResumeList', () => {
  it('renders an empty state linking directly to /create when no resumes exist', () => {
    const html = renderList(<ResumeList resumes={[]} />);

    expect(html).toContain('No resumes yet');
    expect(html).toContain('Create your first resume');
    expect(html).toContain('href="/create"');
  });

  it('renders resume cards sorted deterministically by updatedAt descending with editor links', () => {
    const older = {
      ...createEmptyResumeDocument('Older Resume'),
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    };
    const newest = {
      ...createEmptyResumeDocument('Newest Resume'),
      revision: 3,
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-05T14:30:00.000Z',
    };
    const middle = {
      ...createEmptyResumeDocument('Middle Resume'),
      revision: 2,
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-03T12:00:00.000Z',
    };

    const html = renderList(<ResumeList resumes={[older, middle, newest]} />);

    const newestIdx = html.indexOf('Newest Resume');
    const middleIdx = html.indexOf('Middle Resume');
    const olderIdx = html.indexOf('Older Resume');

    expect(newestIdx).toBeGreaterThan(-1);
    expect(middleIdx).toBeGreaterThan(newestIdx);
    expect(olderIdx).toBeGreaterThan(middleIdx);
    expect(html).toContain(`href="/editor/${newest.id}"`);
    expect(html).not.toMatch(/Revision \d/);
    expect(html).not.toContain('(UTC)');
  });

  it('renders accessible loading and error states', () => {
    const loadingHtml = renderList(<ResumeList resumes={[]} loading />);
    expect(loadingHtml).toContain('role="status"');
    expect(loadingHtml).toContain('Loading local resumes…');

    const errorHtml = renderList(
      <ResumeList
        resumes={[]}
        errorMessage="Local IndexedDB storage operation failed."
        onRetry={vi.fn()}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Local IndexedDB storage operation failed.');
    expect(errorHtml).toContain('Retry loading');
  });

  it('renders accessible duplicate control, busy state, status banner, and creates an independent copy', async () => {
    const db = createDatabase({
      name: `resumeforge-dashboard-dup-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    openDbs.push(db);
    const repo = createResumeRepository(db);

    const created = await repo.create({ title: 'Staff Engineer', summary: 'Original summary' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const duplicated = await repo.duplicate(created.value.id);
    expect(duplicated.ok).toBe(true);
    if (!duplicated.ok) return;

    expect(duplicated.value.id).not.toBe(created.value.id);
    expect(duplicated.value.title).toBe('Staff Engineer (Copy)');

    // Mutating the duplicate leaves the original completely independent
    await repo.update(duplicated.value.id, 1, { summary: 'Changed copy summary' });
    const originalAfter = await repo.get(created.value.id);
    expect(originalAfter.ok).toBe(true);
    if (originalAfter.ok) {
      expect(originalAfter.value.summary).toBe('Original summary');
    }

    const html = renderList(
      <ResumeList
        resumes={[created.value, duplicated.value]}
        duplicatingId={created.value.id}
        onDuplicate={vi.fn()}
        actionStatus={`Created copy: ${duplicated.value.title}`}
      />,
    );

    expect(html).toContain('aria-label="Duplicate Staff Engineer"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Created copy: Staff Engineer (Copy)');
  });

  it('offers three first-run choices: blank, import and sample', () => {
    const html = renderList(<ResumeList resumes={[]} onCreateSample={vi.fn()} />);
    expect(html).toContain('data-slot="first-run"');
    expect(html).toContain('Create your first resume');
    expect(html).toContain('Import an existing resume');
    expect(html).toContain('href="/create?import=1"');
    expect(html).toContain('Try a sample resume');
  });

  it('shows search and sort only once there are at least two resumes, plus an Import action', () => {
    const one = renderList(<ResumeList resumes={[createEmptyResumeDocument('Only')]} />);
    expect(one).not.toContain('Search resumes');
    expect(one).toContain('Import resume');

    const two = renderList(
      <ResumeList resumes={[createEmptyResumeDocument('One'), createEmptyResumeDocument('Two')]} />,
    );
    expect(two).toContain('Search resumes');
    expect(two).toContain('Sort by');
    expect(two).toContain('Recently updated');
  });
});
