import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import v1Fixture from '../../../fixtures/storage-migration-v1.json';
import { createId, type ResumeDocument } from '../core';
import { checkStorageHealth, createDatabase, type PreferenceRecord } from './db';
import {
  DB_STORE_SCHEMAS,
  openAndMigrateDatabase,
  STORAGE_MIGRATIONS,
  validateMigrationRegistry,
  type StorageMigrationStep,
} from './migrations';

describe('storage migrations and future-version safety', () => {
  it('upgrades a v1 fixture database to a newer version without losing any existing records', async () => {
    const idb = new IDBFactory();
    const dbName = `resumeforge-migrate-${createId()}`;

    // 1. Seed a v1 database from the synthetic v1 fixture
    const v1Db = createDatabase({ name: dbName, indexedDB: idb, IDBKeyRange });
    const v1Open = await openAndMigrateDatabase(v1Db, 1);
    expect(v1Open.ok).toBe(true);

    const seededResumes = v1Fixture.resumes as unknown as ResumeDocument[];
    const seededPrefs = v1Fixture.preferences as PreferenceRecord[];
    await v1Db.resumes.bulkAdd(seededResumes);
    await v1Db.preferences.bulkAdd(seededPrefs);
    v1Db.close();

    // 2. Re-open with a v2 migration step that preserves all stores and backfills metadata
    const v2Migrations: ReadonlyArray<StorageMigrationStep> = [
      ...STORAGE_MIGRATIONS,
      {
        version: 2,
        description: 'Add title index to resumes and record migration watermark in preferences.',
        stores: {
          ...DB_STORE_SCHEMAS,
          resumes: 'id, updatedAt, title',
        },
        upgrade: async (tx) => {
          await tx.table('preferences').put({
            key: 'lastMigratedDbVersion',
            schemaVersion: 1,
            value: 2,
            updatedAt: '2026-12-05T12:00:00.000Z',
          });
        },
      },
    ];

    const v2Db = createDatabase({
      name: dbName,
      indexedDB: idb,
      IDBKeyRange,
      migrations: v2Migrations,
    });
    const v2Open = await openAndMigrateDatabase(v2Db, 2);
    expect(v2Open.ok).toBe(true);
    if (v2Open.ok) {
      expect(v2Open.dbVersion).toBe(2);
    }

    // 3. Verify all original v1 fixture records survived intact + new v2 migration ran
    const resumesAfter = await v2Db.resumes.toArray();
    expect(resumesAfter).toEqual(seededResumes);

    const themePref = await v2Db.preferences.get('theme');
    expect(themePref).toEqual(seededPrefs[0]);

    const watermark = await v2Db.preferences.get('lastMigratedDbVersion');
    expect(watermark?.value).toBe(2);

    v2Db.close();
  });

  it('fails safely with incompatible_future_db when opening a database from a newer version without deleting data', async () => {
    const idb = new IDBFactory();
    const dbName = `resumeforge-future-${createId()}`;
    const futureRecord = {
      id: '99999999-9999-4999-8999-999999999999',
      title: 'Future v99 Resume',
      updatedAt: '2028-01-01T00:00:00.000Z',
    };

    // Create a version-99 IndexedDB directly to simulate a newer app release
    await new Promise<void>((resolve, reject) => {
      const req = idb.open(dbName, 99);
      req.onupgradeneeded = () => {
        const nativeDb = req.result;
        const store = nativeDb.createObjectStore('resumes', { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      };
      req.onsuccess = () => {
        const nativeDb = req.result;
        const tx = nativeDb.transaction(['resumes'], 'readwrite');
        tx.objectStore('resumes').add(futureRecord);
        tx.oncomplete = () => {
          nativeDb.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    // Attempting to open with our v1 adapter must fail safely without destroying data
    const v1Db = createDatabase({ name: dbName, indexedDB: idb, IDBKeyRange });
    const health = await checkStorageHealth(v1Db);
    expect(health.ok).toBe(false);
    if (!health.ok) {
      expect(health.kind).toBe('incompatible_future_db');
      expect(health.supportedVersion).toBe(1);
    }

    // Confirm the future database and its user data are still completely intact
    const preserved = await new Promise<unknown>((resolve, reject) => {
      const req = idb.open(dbName, 99);
      req.onsuccess = () => {
        const nativeDb = req.result;
        const tx = nativeDb.transaction(['resumes'], 'readonly');
        const getReq = tx.objectStore('resumes').get(futureRecord.id);
        getReq.onsuccess = () => {
          nativeDb.close();
          resolve(getReq.result);
        };
        getReq.onerror = () => reject(getReq.error);
      };
      req.onerror = () => reject(req.error);
    });
    expect(preserved).toEqual(futureRecord);
  });

  it('rejects malformed migration registries (empty, non-increasing, duplicate, or undescribed steps)', () => {
    expect(() => validateMigrationRegistry([])).toThrow(/at least one/);
    expect(() =>
      validateMigrationRegistry([{ version: 0, description: 'Invalid zero', stores: {} }]),
    ).toThrow(/Invalid storage migration version/);
    expect(() =>
      validateMigrationRegistry([
        { version: 1, description: 'v1', stores: {} },
        { version: 1, description: 'duplicate v1', stores: {} },
      ]),
    ).toThrow(/strictly increase/);
    expect(() =>
      validateMigrationRegistry([
        { version: 2, description: 'v2', stores: {} },
        { version: 1, description: 'backward v1', stores: {} },
      ]),
    ).toThrow(/strictly increase/);
    expect(() =>
      validateMigrationRegistry([{ version: 1, description: '   ', stores: {} }]),
    ).toThrow(/description/);
  });
});
