import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createId } from '../../modules/core';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { createSampleResume, SAMPLE_RESUME_TITLE } from './createSampleResume';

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

describe('createSampleResume (RF-208)', () => {
  it('stores a clearly named sample with real content in one call', async () => {
    const db = createDatabase({
      name: `resumeforge-sample-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    openDbs.push(db);
    const repo = createResumeRepository(db);
    const result = await createSampleResume(repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe(SAMPLE_RESUME_TITLE);
    expect(result.value.contact.fullName).toBe('Jordan Taylor');
    expect(result.value.experience.length).toBeGreaterThan(0);
    expect((await repo.list()).ok).toBe(true);
  });

  it('surfaces a storage failure instead of throwing', async () => {
    const result = await createSampleResume({
      create: async () => ({ ok: false, error: { kind: 'quota', message: 'Storage is full.' } }),
    });
    expect(result).toEqual({
      ok: false,
      error: { kind: 'quota', message: 'Storage is full.' },
    });
  });
});
