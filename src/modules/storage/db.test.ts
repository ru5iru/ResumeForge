import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createEmptyResumeDocument,
  createId,
  nowUtcTimestamp,
  type SourceOverride,
  type VersionSnapshot,
} from '../core';
import {
  checkStorageHealth,
  createDatabase,
  DB_SCHEMA_VERSION,
  DB_STORE_SCHEMAS,
  type ResumeForgeDatabase,
  type StoredArtifactRecord,
} from './db';

const openDbs: ResumeForgeDatabase[] = [];

function createTestDb(): ResumeForgeDatabase {
  const db = createDatabase({
    name: `resumeforge-test-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return db;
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

describe('Dexie IndexedDB adapter', () => {
  it('opens with all 6 typed object stores and expected indexes', async () => {
    const db = createTestDb();
    const health = await checkStorageHealth(db);

    expect(health.ok).toBe(true);
    if (health.ok) {
      expect(health.dbVersion).toBe(DB_SCHEMA_VERSION);
      expect(health.stores).toEqual(Object.keys(DB_STORE_SCHEMAS).sort());
    }

    const expectedIndexes: Record<string, string[]> = {
      resumes: ['updatedAt'],
      sourceOverrides: ['updatedAt'],
      versions: ['resumeId', '[resumeId+createdAt]'],
      artifacts: ['resumeId', 'sourceHash', 'pdfHash'],
      drafts: ['updatedAt'],
      preferences: [],
    };

    for (const [storeName, indexes] of Object.entries(expectedIndexes)) {
      const table = db.table(storeName);
      const actual = table.schema.indexes.map((idx) => idx.name).sort();
      expect(actual, `indexes for ${storeName}`).toEqual([...indexes].sort());
    }
  });

  it('enforces primary key uniqueness and rejects duplicate IDs with ConstraintError', async () => {
    const db = createTestDb();
    await db.open();

    const doc = createEmptyResumeDocument('Primary Key Test');
    await db.resumes.add(doc);
    await expect(db.resumes.add(doc)).rejects.toMatchObject({ name: 'ConstraintError' });

    const override: SourceOverride = {
      resumeId: doc.id,
      mode: 'custom',
      detached: true,
      source: '\\documentclass{article}\\begin{document}Hi\\end{document}',
      baseRevision: 1,
      baseHash: 'a'.repeat(64),
      updatedAt: nowUtcTimestamp(),
    };
    await db.sourceOverrides.add(override);
    await expect(db.sourceOverrides.add(override)).rejects.toMatchObject({
      name: 'ConstraintError',
    });

    const pref = {
      key: 'theme',
      schemaVersion: 1 as const,
      value: 'dark',
      updatedAt: nowUtcTimestamp(),
    };
    await db.preferences.add(pref);
    await expect(db.preferences.add(pref)).rejects.toMatchObject({ name: 'ConstraintError' });
  });

  it('supports querying secondary and compound indexes on resumes, versions, and artifacts', async () => {
    const db = createTestDb();
    await db.open();

    const olderDoc = {
      ...createEmptyResumeDocument('Older Resume'),
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const newerDoc = {
      ...createEmptyResumeDocument('Newer Resume'),
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    };
    await db.resumes.bulkAdd([olderDoc, newerDoc]);

    const ordered = await db.resumes.orderBy('updatedAt').reverse().toArray();
    expect(ordered.map((r) => r.id)).toEqual([newerDoc.id, olderDoc.id]);

    const snap1: VersionSnapshot = {
      id: createId(),
      resumeId: newerDoc.id,
      revision: 1,
      sourceMode: 'generated',
      createdAt: '2026-06-01T01:00:00.000Z',
      document: newerDoc,
    };
    const snap2: VersionSnapshot = {
      id: createId(),
      resumeId: newerDoc.id,
      revision: 1,
      sourceMode: 'generated',
      createdAt: '2026-06-02T01:00:00.000Z',
      document: newerDoc,
    };
    await db.versions.bulkAdd([snap1, snap2]);

    const compoundResults = await db.versions
      .where('[resumeId+createdAt]')
      .between([newerDoc.id, '2026-06-01T00:00:00.000Z'], [newerDoc.id, '2026-06-02T23:59:59.999Z'])
      .toArray();
    expect(compoundResults.map((v) => v.id)).toEqual([snap1.id, snap2.id]);

    const sourceHash = 'c'.repeat(64);
    const pdfHash = 'd'.repeat(64);
    const artifact: StoredArtifactRecord = {
      id: createId(),
      resumeId: newerDoc.id,
      compileJobId: createId(),
      sourceMode: 'generated',
      sourceRevision: 1,
      source: '\\documentclass{article}\\begin{document}Test\\end{document}',
      sourceHash,
      pdfHash,
      pdfByteLength: 4,
      pageCount: 1,
      compilerEngineVersion: 'busytex-2026-01',
      templateId: 'classic',
      templateVersion: '1.0.0',
      createdAt: nowUtcTimestamp(),
      pdfBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    };
    await db.artifacts.add(artifact);

    const bySourceHash = await db.artifacts.where('sourceHash').equals(sourceHash).toArray();
    const byPdfHash = await db.artifacts.where('pdfHash').equals(pdfHash).toArray();
    expect(bySourceHash.map((a) => a.id)).toEqual([artifact.id]);
    expect(byPdfHash.map((a) => a.id)).toEqual([artifact.id]);
  });
});
