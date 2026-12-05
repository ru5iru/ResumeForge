import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createCustomSection, createId, isValidId, utcTimestampSchema } from '../core';
import { createDatabase, type ResumeForgeDatabase } from './db';
import { createResumeRepository, mapStorageError } from './resumeRepository';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepo() {
  const db = createDatabase({
    name: `resumeforge-repo-${createId()}`,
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

describe('resumeRepository.create()', () => {
  it('creates a validated v1 record with UTC timestamps and revision 1 that round-trips identically', async () => {
    const { db, repo } = createTestRepo();
    const customSection = createCustomSection('Volunteering', ['Open-source maintainer']);

    const created = await repo.create({
      title: 'Alex Example — Platform Engineer',
      contact: {
        fullName: 'Alex Example',
        email: 'alex@example.invalid',
        links: [{ id: createId(), label: 'GitHub', url: 'https://github.com/alex-example' }],
      },
      summary: 'Local-first systems builder.',
      customSections: [customSection],
      layout: { pageSize: 'Letter' },
    });

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const doc = created.value;
    expect(doc.schemaVersion).toBe(1);
    expect(isValidId(doc.id)).toBe(true);
    expect(doc.revision).toBe(1);
    expect(utcTimestampSchema.safeParse(doc.createdAt).success).toBe(true);
    expect(doc.updatedAt).toBe(doc.createdAt);
    expect(doc.layout.pageSize).toBe('Letter');
    expect(doc.sectionOrder).toContain(`custom:${customSection.id}`);

    // Verify exact round-trip from IndexedDB
    const stored = await db.resumes.get(doc.id);
    expect(stored).toEqual(doc);
  });

  it('creates a valid default blank draft when called with no arguments', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.create();

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.value.title).toBe('Untitled Resume');
    expect(created.value.revision).toBe(1);
    expect(await db.resumes.get(created.value.id)).toEqual(created.value);
  });

  it('rejects invalid input before writing anything to IndexedDB', async () => {
    const { db, repo } = createTestRepo();

    const invalidResult = await repo.create({
      title: 'Bad Contact Resume',
      contact: {
        fullName: 'Alex Example',
        email: 'not-a-valid-email',
        links: [],
      },
    });

    expect(invalidResult.ok).toBe(false);
    if (!invalidResult.ok) {
      expect(invalidResult.error.kind).toBe('invalid');
    }

    // Confirm nothing was persisted on validation failure
    expect(await db.resumes.count()).toBe(0);
  });

  it('maps QuotaExceededError, ConstraintError, and generic storage errors cleanly', () => {
    expect(mapStorageError({ name: 'QuotaExceededError' }).kind).toBe('quota');
    expect(mapStorageError({ name: 'ConstraintError' }).kind).toBe('conflict');
    expect(mapStorageError(new Error('Sensitive internal error')).kind).toBe('storage');
    expect(mapStorageError(new Error('Sensitive internal error')).message).not.toContain(
      'Sensitive',
    );
  });
});
