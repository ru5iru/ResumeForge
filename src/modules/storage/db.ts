import Dexie, { type EntityTable } from 'dexie';
import type {
  EntityId,
  GeneratedArtifact,
  ResumeDocument,
  SourceOverride,
  UtcTimestamp,
  VersionSnapshot,
} from '../core';

export const DB_NAME = 'resumeforge';
export const DB_SCHEMA_VERSION = 1;

export const DB_STORE_SCHEMAS = {
  resumes: 'id, updatedAt',
  sourceOverrides: 'resumeId, updatedAt',
  versions: 'id, resumeId, [resumeId+createdAt]',
  artifacts: 'id, resumeId, sourceHash, pdfHash',
  drafts: 'resumeId, updatedAt',
  preferences: 'key',
} as const;

export type StoreName = keyof typeof DB_STORE_SCHEMAS;

export interface StoredArtifactRecord extends GeneratedArtifact {
  readonly pdfBytes: Uint8Array;
}

export interface DraftRecord {
  readonly resumeId: EntityId;
  readonly payload: ResumeDocument;
  readonly baseRevision: number;
  readonly updatedAt: UtcTimestamp;
}

export interface PreferenceRecord {
  readonly key: string;
  readonly schemaVersion: 1;
  readonly value: unknown;
  readonly updatedAt: UtcTimestamp;
}

export interface CreateDatabaseOptions {
  readonly name?: string;
  readonly indexedDB?: IDBFactory;
  readonly IDBKeyRange?: typeof IDBKeyRange;
}

export class ResumeForgeDatabase extends Dexie {
  resumes!: EntityTable<ResumeDocument, 'id'>;
  sourceOverrides!: EntityTable<SourceOverride, 'resumeId'>;
  versions!: EntityTable<VersionSnapshot, 'id'>;
  artifacts!: EntityTable<StoredArtifactRecord, 'id'>;
  drafts!: EntityTable<DraftRecord, 'resumeId'>;
  preferences!: EntityTable<PreferenceRecord, 'key'>;

  constructor(options: CreateDatabaseOptions = {}) {
    const dexieOptions =
      options.indexedDB || options.IDBKeyRange
        ? {
            ...(options.indexedDB ? { indexedDB: options.indexedDB } : {}),
            ...(options.IDBKeyRange ? { IDBKeyRange: options.IDBKeyRange } : {}),
          }
        : undefined;

    super(options.name ?? DB_NAME, dexieOptions);
    this.version(DB_SCHEMA_VERSION).stores({ ...DB_STORE_SCHEMAS });
  }
}

export function createDatabase(options: CreateDatabaseOptions = {}): ResumeForgeDatabase {
  return new ResumeForgeDatabase(options);
}

let defaultDatabase: ResumeForgeDatabase | null = null;

/**
 * Internal singleton accessor for storage repositories.
 * Never re-exported from src/modules/storage/index.ts so UI cannot touch Dexie tables directly.
 */
export function getDefaultDatabase(): ResumeForgeDatabase {
  if (!defaultDatabase) {
    defaultDatabase = createDatabase();
  }
  return defaultDatabase;
}

export type StorageHealthResult =
  | {
      readonly ok: true;
      readonly dbName: string;
      readonly dbVersion: number;
      readonly stores: ReadonlyArray<string>;
    }
  | {
      readonly ok: false;
      readonly kind: 'unavailable' | 'open_failed';
      readonly message: string;
    };

export async function checkStorageHealth(db?: ResumeForgeDatabase): Promise<StorageHealthResult> {
  if (!db && typeof globalThis.indexedDB === 'undefined') {
    return {
      ok: false,
      kind: 'unavailable',
      message: 'IndexedDB is not available in this browser environment.',
    };
  }

  try {
    const target = db ?? getDefaultDatabase();
    await target.open();
    const stores = target.tables.map((table) => table.name).sort();
    return {
      ok: true,
      dbName: target.name,
      dbVersion: target.verno,
      stores,
    };
  } catch {
    return {
      ok: false,
      kind: 'open_failed',
      message: 'Could not open local IndexedDB storage.',
    };
  }
}
