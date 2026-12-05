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

describe('resumeRepository.get()', () => {
  it('fetches an existing resume and returns a cloned validated document', async () => {
    const { repo } = createTestRepo();
    const created = await repo.create({ title: 'Staff Engineer' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const fetched = await repo.get(created.value.id);
    expect(fetched.ok).toBe(true);
    if (!fetched.ok) return;

    expect(fetched.value).toEqual(created.value);

    // Mutating the returned object must not affect subsequent reads
    fetched.value.title = 'Mutated Locally';
    const refetched = await repo.get(created.value.id);
    expect(refetched.ok).toBe(true);
    if (refetched.ok) {
      expect(refetched.value.title).toBe('Staff Engineer');
    }
  });

  it('returns typed not_found for missing or unknown IDs', async () => {
    const { repo } = createTestRepo();

    const missingUuid = await repo.get(createId());
    expect(missingUuid.ok).toBe(false);
    if (!missingUuid.ok) {
      expect(missingUuid.error.kind).toBe('not_found');
    }

    const emptyId = await repo.get('');
    expect(emptyId.ok).toBe(false);
    if (!emptyId.ok) {
      expect(emptyId.error.kind).toBe('not_found');
    }
  });

  it('fails closed with typed invalid error when stored data is corrupt', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.create({ title: 'Valid Draft' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Simulate corrupt record persisted directly in IndexedDB
    await db.resumes.put({
      ...created.value,
      contact: { fullName: 'Alex', email: 'not-an-email', links: [] },
    });

    const fetched = await repo.get(created.value.id);
    expect(fetched.ok).toBe(false);
    if (!fetched.ok) {
      expect(fetched.error.kind).toBe('invalid');
    }
  });
});

describe('resumeRepository.list()', () => {
  it('returns an empty list when no resumes exist', async () => {
    const { repo } = createTestRepo();
    const result = await repo.list();
    expect(result).toEqual({ ok: true, value: [] });
  });

  it('sorts deterministically by updatedAt desc, createdAt desc, then id asc', async () => {
    const { db, repo } = createTestRepo();

    const first = await repo.create({ title: 'Older' });
    const second = await repo.create({ title: 'Tie Older Created' });
    const third = await repo.create({ title: 'Tie Newer Created A' });
    const fourth = await repo.create({ title: 'Tie Newer Created B' });
    const fifth = await repo.create({ title: 'Newest' });

    if (!first.ok || !second.ok || !third.ok || !fourth.ok || !fifth.ok) {
      throw new Error('Failed to create test fixtures');
    }

    const idA = '00000000-0000-4000-8000-000000000001';
    const idB = '00000000-0000-4000-8000-000000000002';

    await db.resumes.clear();
    await db.resumes.bulkAdd([
      {
        ...first.value,
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z',
      },
      {
        ...second.value,
        createdAt: '2026-01-02T09:00:00.000Z',
        updatedAt: '2026-01-03T12:00:00.000Z',
      },
      {
        ...fourth.value,
        id: idB,
        createdAt: '2026-01-02T11:00:00.000Z',
        updatedAt: '2026-01-03T12:00:00.000Z',
      },
      {
        ...third.value,
        id: idA,
        createdAt: '2026-01-02T11:00:00.000Z',
        updatedAt: '2026-01-03T12:00:00.000Z',
      },
      {
        ...fifth.value,
        createdAt: '2026-01-04T08:00:00.000Z',
        updatedAt: '2026-01-04T08:00:00.000Z',
      },
    ]);

    const listed = await repo.list();
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;

    expect(listed.value.map((doc) => doc.title)).toEqual([
      'Newest',
      'Tie Newer Created A',
      'Tie Newer Created B',
      'Tie Older Created',
      'Older',
    ]);
  });

  it('fails closed with typed invalid error if any stored resume is corrupt', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.create({ title: 'Good Resume' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await db.resumes.put({
      ...created.value,
      id: createId(),
      revision: 0,
    });

    const listed = await repo.list();
    expect(listed.ok).toBe(false);
    if (!listed.ok) {
      expect(listed.error.kind).toBe('invalid');
    }
  });
});
