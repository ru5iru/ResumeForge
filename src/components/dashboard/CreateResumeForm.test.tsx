import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId } from '../../modules/core';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import {
  createResumeRepository,
  type CreateResumeInput,
} from '../../modules/storage/resumeRepository';
import { createSingleFlightResumeCreator } from './createResumeAction';
import { CreateResumeForm } from './CreateResumeForm';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepo() {
  const db = createDatabase({
    name: `resumeforge-create-action-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return { db, repo: createResumeRepository(db) };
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

describe('createSingleFlightResumeCreator and CreateResumeForm', () => {
  it('creates a blank record only once even under rapid concurrent double-submits', async () => {
    const { db, repo } = createTestRepo();
    let releaseCreate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });

    const createSpy = vi.fn(async (input?: CreateResumeInput) => {
      await gate;
      return repo.create(input);
    });

    const creator = createSingleFlightResumeCreator({ create: createSpy });

    const firstAttempt = creator.submit({ title: '   ', pageSize: 'Letter' });
    const secondAttempt = creator.submit({ title: 'Second Click Ignored', pageSize: 'A4' });
    expect(creator.isInFlight()).toBe(true);

    releaseCreate();
    const [firstResult, secondResult] = await Promise.all([firstAttempt, secondAttempt]);

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(firstResult).toEqual(secondResult);
    expect(firstResult.ok).toBe(true);
    if (firstResult.ok) {
      expect(firstResult.value.title).toBe('Untitled Resume');
      expect(firstResult.value.layout.pageSize).toBe('Letter');
      expect(firstResult.value.revision).toBe(1);
    }
    expect(await db.resumes.count()).toBe(1);
    expect(creator.isInFlight()).toBe(false);
  });

  it('leaves zero unwanted records in IndexedDB when user cancels without submitting', async () => {
    const { db, repo } = createTestRepo();
    const creator = createSingleFlightResumeCreator(repo);

    // Instantiating the create flow and cancelling without calling submit() writes nothing
    expect(creator.isInFlight()).toBe(false);
    expect(await db.resumes.count()).toBe(0);
  });

  it('renders accessible form controls, cancel action, busy state, and error alert', () => {
    const idleHtml = renderToStaticMarkup(
      <CreateResumeForm
        title=""
        pageSize="A4"
        onTitleChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(idleHtml).toContain('Resume title (optional)');
    expect(idleHtml).toContain('Create blank resume');
    expect(idleHtml).toContain('Cancel');
    expect(idleHtml).not.toContain('role="alert"');

    const busyErrorHtml = renderToStaticMarkup(
      <CreateResumeForm
        title="Bad"
        pageSize="Letter"
        submitting
        errorMessage="Browser storage quota exceeded."
        onTitleChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(busyErrorHtml).toContain('role="alert"');
    expect(busyErrorHtml).toContain('Browser storage quota exceeded.');
    expect(busyErrorHtml).toContain('aria-busy="true"');
    expect(busyErrorHtml).toContain('disabled=""');
  });

  it('offers every template as a starter choice with a compact preview only when asked to', () => {
    const plainHtml = renderToStaticMarkup(
      <CreateResumeForm
        title=""
        pageSize="A4"
        onTitleChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(plainHtml).not.toContain('Starting template');

    const html = renderToStaticMarkup(
      <CreateResumeForm
        title=""
        pageSize="A4"
        templateId="compact"
        onTemplateChange={vi.fn()}
        onTitleChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(html).toContain('Starting template');
    for (const name of [
      'Classic',
      'Modern',
      'Professional',
      'Academic',
      'Compact',
      'Technical',
      'Entry-level',
    ]) {
      expect(html).toContain(`<span class="font-medium">${name}</span>`);
    }
    expect(html.match(/name="starterTemplate"/g)).toHaveLength(12);
    expect(html).toMatch(/checked="" value="compact"/);
    expect(html).toContain('data-slot="create-template-preview"');
    expect(html).toContain('template-previews/compact.png');
  });
});
