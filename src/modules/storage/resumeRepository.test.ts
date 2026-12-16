import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createCustomSection,
  createId,
  isValidId,
  nowUtcTimestamp,
  toCustomSectionKey,
  utcTimestampSchema,
  type ResumeDocument,
} from '../core';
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

describe('resumeRepository.update()', () => {
  it('atomically persists validated changes, increments revision, and preserves immutable metadata', async () => {
    const { repo } = createTestRepo();
    const created = await repo.create({
      title: 'Initial Draft',
      summary: 'Initial summary',
      layout: { pageSize: 'A4', fontSizePt: 10 },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await repo.update(created.value.id, 1, {
      title: 'Updated Draft',
      summary: undefined,
      layout: { pageSize: 'Letter' },
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    expect(updated.value.id).toBe(created.value.id);
    expect(updated.value.createdAt).toBe(created.value.createdAt);
    expect(updated.value.updatedAt >= created.value.updatedAt).toBe(true);
    expect(updated.value.revision).toBe(2);
    expect(updated.value.title).toBe('Updated Draft');
    expect(updated.value.summary).toBeUndefined();
    expect(updated.value.layout.pageSize).toBe('Letter');
    expect(updated.value.layout.fontSizePt).toBe(10);

    const fetched = await repo.get(created.value.id);
    expect(fetched).toEqual(updated);
  });

  it('rejects stale revision with conflict and currentRevision without overwriting', async () => {
    const { repo } = createTestRepo();
    const created = await repo.create({ title: 'Rev 1' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const rev2 = await repo.update(created.value.id, 1, { title: 'Rev 2' });
    expect(rev2.ok).toBe(true);

    const stale = await repo.update(created.value.id, 1, { title: 'Stale Overwrite' });
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.error.kind).toBe('conflict');
      if (stale.error.kind === 'conflict') {
        expect(stale.error.currentRevision).toBe(2);
      }
    }

    const fetched = await repo.get(created.value.id);
    expect(fetched.ok).toBe(true);
    if (fetched.ok) {
      expect(fetched.value.title).toBe('Rev 2');
      expect(fetched.value.revision).toBe(2);
    }
  });

  it('prevents silent overwrites under concurrent multi-tab updates at the same revision', async () => {
    const { db, repo: tabA } = createTestRepo();
    const tabB = createResumeRepository(db);

    const created = await tabA.create({ title: 'Shared Base' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const [resultA, resultB] = await Promise.all([
      tabA.update(created.value.id, 1, { title: 'Tab A Edit' }),
      tabB.update(created.value.id, 1, { title: 'Tab B Edit' }),
    ]);

    const results = [resultA, resultB];
    const winners = results.filter((r) => r.ok);
    const losers = results.filter((r) => !r.ok);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);

    const winner = winners[0];
    const loser = losers[0];
    if (winner?.ok && loser && !loser.ok) {
      expect(winner.value.revision).toBe(2);
      expect(loser.error.kind).toBe('conflict');
      if (loser.error.kind === 'conflict') {
        expect(loser.error.currentRevision).toBe(2);
      }

      const persisted = await tabA.get(created.value.id);
      expect(persisted).toEqual(winner);
    }
  });

  it('returns not_found for missing ID and invalid for bad revision or invalid patch without mutating storage', async () => {
    const { repo } = createTestRepo();

    const missing = await repo.update(createId(), 1, { title: 'Ghost' });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.kind).toBe('not_found');
    }

    const created = await repo.create({ title: 'Clean Record' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const badRev = await repo.update(created.value.id, 0, { title: 'Bad Rev' });
    expect(badRev.ok).toBe(false);
    if (!badRev.ok) {
      expect(badRev.error.kind).toBe('invalid');
    }

    const badPatch = await repo.update(created.value.id, 1, {
      contact: { fullName: 'Alex', email: 'invalid-email', links: [] },
    });
    expect(badPatch.ok).toBe(false);
    if (!badPatch.ok) {
      expect(badPatch.error.kind).toBe('invalid');
    }

    const unchanged = await repo.get(created.value.id);
    expect(unchanged).toEqual(created);
  });
});

function collectAllEntityIds(doc: ResumeDocument): string[] {
  return [
    doc.id,
    ...doc.contact.links.map((l) => l.id),
    ...doc.experience.flatMap((e) => [e.id, ...e.bullets.map((b) => b.id)]),
    ...doc.education.map((e) => e.id),
    ...doc.skills.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]),
    ...doc.projects.flatMap((p) => [
      p.id,
      ...p.links.map((l) => l.id),
      ...p.technologies.map((t) => t.id),
      ...p.bullets.map((b) => b.id),
    ]),
    ...doc.certifications.map((c) => c.id),
    ...doc.achievements.map((a) => a.id),
    ...doc.languages.map((l) => l.id),
    ...doc.publications.map((p) => p.id),
    ...doc.customSections.flatMap((cs) => [cs.id, ...cs.entries.map((e) => e.id)]),
  ];
}

describe('resumeRepository.duplicate()', () => {
  it('regenerates all document and nested IDs, remaps custom section keys, and isolates mutable state', async () => {
    const { repo } = createTestRepo();
    const customSection = createCustomSection('Volunteering', ['Open-source maintainer']);
    const customKey = toCustomSectionKey(customSection.id);

    const created = await repo.create({
      title: 'Principal Engineer',
      contact: {
        fullName: 'Alex Example',
        email: 'alex@example.invalid',
        links: [{ id: createId(), label: 'GitHub', url: 'https://github.com/alex-example' }],
      },
      summary: 'Systems builder.',
      experience: [
        {
          id: createId(),
          company: 'Acme Corp',
          role: 'Staff Engineer',
          start: { year: 2022, month: 3 },
          current: true,
          bullets: [{ id: createId(), text: 'Shipped local-first compiler' }],
        },
      ],
      education: [
        {
          id: createId(),
          institution: 'State University',
          qualification: 'BSc Computer Science',
          start: { year: 2016 },
          end: { year: 2020 },
        },
      ],
      skills: [
        {
          id: createId(),
          label: 'Languages',
          items: [{ id: createId(), text: 'TypeScript' }],
        },
      ],
      projects: [
        {
          id: createId(),
          title: 'ResumeForge',
          links: [{ id: createId(), label: 'Repo', url: 'https://example.invalid/repo' }],
          technologies: [{ id: createId(), text: 'TypeScript' }],
          bullets: [{ id: createId(), text: 'Zero-backend PWA' }],
        },
      ],
      certifications: [{ id: createId(), name: 'Cloud Architect' }],
      achievements: [{ id: createId(), text: 'Best Paper Award' }],
      languages: [{ id: createId(), text: 'English (Fluent)' }],
      publications: [{ id: createId(), text: 'Local-First Software Systems' }],
      customSections: [customSection],
      hiddenSections: [customKey],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Advance original to revision 2 to confirm duplicate resets revision to 1
    const originalUpdated = await repo.update(created.value.id, 1, {
      title: 'Principal Engineer v2',
    });
    expect(originalUpdated.ok).toBe(true);
    if (!originalUpdated.ok) return;

    const duplicated = await repo.duplicate(originalUpdated.value.id);
    expect(duplicated.ok).toBe(true);
    if (!duplicated.ok) return;

    const orig = originalUpdated.value;
    const copy = duplicated.value;

    expect(copy.title).toBe('Copy of Principal Engineer v2');
    expect(copy.revision).toBe(1);
    expect(copy.createdAt).toBe(copy.updatedAt);

    // Every single entity ID must be freshly generated (zero intersection)
    const origIds = new Set(collectAllEntityIds(orig));
    const copyIds = collectAllEntityIds(copy);
    expect(copyIds).toHaveLength(origIds.size);
    for (const copyId of copyIds) {
      expect(isValidId(copyId)).toBe(true);
      expect(origIds.has(copyId)).toBe(false);
    }

    // Custom section key remapped consistently in sectionOrder and hiddenSections
    const newCustomSection = copy.customSections[0];
    expect(newCustomSection).toBeDefined();
    if (newCustomSection) {
      const newCustomKey = toCustomSectionKey(newCustomSection.id);
      expect(copy.sectionOrder).toContain(newCustomKey);
      expect(copy.sectionOrder).not.toContain(customKey);
      expect(copy.hiddenSections).toContain(newCustomKey);
      expect(copy.hiddenSections).not.toContain(customKey);
    }

    // Mutating the duplicate in memory and via repository must not affect the original
    copy.contact.fullName = 'Mutated Copy Name';
    const updatedCopy = await repo.update(copy.id, 1, {
      title: 'Independent Copy Edit',
      contact: { fullName: 'Changed Copy', links: [] },
    });
    expect(updatedCopy.ok).toBe(true);

    const refetchedOriginal = await repo.get(orig.id);
    expect(refetchedOriginal).toEqual({ ok: true, value: orig });
  });

  it('supports custom title override and clamps 200-character source titles cleanly', async () => {
    const { repo } = createTestRepo();
    const maxTitle = 'A'.repeat(200);
    const created = await repo.create({ title: maxTitle });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const clampedCopy = await repo.duplicate(created.value.id);
    expect(clampedCopy.ok).toBe(true);
    if (clampedCopy.ok) {
      expect(clampedCopy.value.title.length).toBe(200);
      expect(clampedCopy.value.title.startsWith('Copy of ')).toBe(true);
    }

    const customNamed = await repo.duplicate(created.value.id, { title: 'Tailored for Acme' });
    expect(customNamed.ok).toBe(true);
    if (customNamed.ok) {
      expect(customNamed.value.title).toBe('Tailored for Acme');
    }
  });

  it('returns not_found for missing ID and invalid for disallowed custom title without writing', async () => {
    const { db, repo } = createTestRepo();

    const missing = await repo.duplicate(createId());
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.kind).toBe('not_found');
    }

    const created = await repo.create({ title: 'Source Resume' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const invalidTitle = await repo.duplicate(created.value.id, { title: 'Bad\u0000Title' });
    expect(invalidTitle.ok).toBe(false);
    if (!invalidTitle.ok) {
      expect(invalidTitle.error.kind).toBe('invalid');
    }

    expect(await db.resumes.count()).toBe(1);
  });
});

async function seedOwnedRecords(db: ResumeForgeDatabase, doc: ResumeDocument) {
  const now = nowUtcTimestamp();
  const sampleHash = 'a'.repeat(64);
  const artifactId = createId();

  await db.sourceOverrides.put({
    resumeId: doc.id,
    mode: 'custom',
    detached: true,
    source: '\\documentclass{article}\\begin{document}Custom\\end{document}',
    baseRevision: doc.revision,
    baseHash: sampleHash,
    updatedAt: now,
  });

  await db.versions.put({
    id: createId(),
    resumeId: doc.id,
    revision: doc.revision,
    sourceMode: 'generated',
    artifactId,
    label: 'Initial snapshot',
    createdAt: now,
    document: doc,
  });

  await db.artifacts.put({
    id: artifactId,
    resumeId: doc.id,
    compileJobId: createId(),
    sourceMode: 'generated',
    sourceRevision: doc.revision,
    source: '\\documentclass{article}\\begin{document}Generated\\end{document}',
    sourceHash: sampleHash,
    pdfHash: 'b'.repeat(64),
    pdfByteLength: 4,
    pageCount: 1,
    compilerEngineVersion: 'busytex-test',
    templateId: doc.layout.templateId,
    templateVersion: doc.layout.templateVersion,
    createdAt: now,
    pdfBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
  });

  await db.drafts.put({
    resumeId: doc.id,
    payload: doc,
    baseRevision: doc.revision,
    updatedAt: now,
  });
}

describe('resumeRepository.delete()', () => {
  it('atomically deletes only the target resume and its owned stores without affecting other resumes or preferences', async () => {
    const { db, repo } = createTestRepo();
    const targetRes = await repo.create({ title: 'Delete Me' });
    const keeperRes = await repo.create({ title: 'Keep Me' });
    if (!targetRes.ok || !keeperRes.ok) {
      throw new Error('Failed to create test resumes');
    }

    await seedOwnedRecords(db, targetRes.value);
    await seedOwnedRecords(db, keeperRes.value);
    await db.preferences.put({
      key: 'theme',
      schemaVersion: 1,
      value: 'dark',
      updatedAt: nowUtcTimestamp(),
    });

    const deleted = await repo.delete(targetRes.value.id);
    expect(deleted).toEqual({
      ok: true,
      value: {
        id: targetRes.value.id,
        deletedVersions: 1,
        deletedArtifacts: 1,
        deletedSourceOverrides: 1,
        deletedDrafts: 1,
      },
    });

    // Target resume and all its owned records are gone
    expect(await db.resumes.get(targetRes.value.id)).toBeUndefined();
    expect(await db.versions.where('resumeId').equals(targetRes.value.id).count()).toBe(0);
    expect(await db.artifacts.where('resumeId').equals(targetRes.value.id).count()).toBe(0);
    expect(await db.sourceOverrides.get(targetRes.value.id)).toBeUndefined();
    expect(await db.drafts.get(targetRes.value.id)).toBeUndefined();

    // Unrelated resume, its owned records, and global preferences remain intact
    expect(await db.resumes.get(keeperRes.value.id)).toEqual(keeperRes.value);
    expect(await db.versions.where('resumeId').equals(keeperRes.value.id).count()).toBe(1);
    expect(await db.artifacts.where('resumeId').equals(keeperRes.value.id).count()).toBe(1);
    expect(await db.sourceOverrides.get(keeperRes.value.id)).toBeDefined();
    expect(await db.drafts.get(keeperRes.value.id)).toBeDefined();
    expect(await db.preferences.get('theme')).toBeDefined();
  });

  it('rolls back all child deletions if a failure occurs mid-transaction', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.create({ title: 'Protected By Rollback' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await seedOwnedRecords(db, created.value);

    // Inject failure on the final delete step after versions/artifacts/overrides/drafts were deleted
    const deleteSpy = vi
      .spyOn(db.resumes, 'delete')
      .mockRejectedValueOnce(new Error('Simulated IndexedDB write failure'));

    const result = await repo.delete(created.value.id);
    deleteSpy.mockRestore();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('storage');
    }

    // Every store must have rolled back completely
    expect(await db.resumes.get(created.value.id)).toEqual(created.value);
    expect(await db.versions.where('resumeId').equals(created.value.id).count()).toBe(1);
    expect(await db.artifacts.where('resumeId').equals(created.value.id).count()).toBe(1);
    expect(await db.sourceOverrides.get(created.value.id)).toBeDefined();
    expect(await db.drafts.get(created.value.id)).toBeDefined();
  });

  it('returns typed not_found when deleting a missing resume ID', async () => {
    const { repo } = createTestRepo();
    const result = await repo.delete(createId());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('not_found');
    }
  });
});
