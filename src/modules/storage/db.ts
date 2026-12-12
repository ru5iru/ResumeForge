import Dexie, { type EntityTable } from 'dexie';
import type {
  EntityId,
  GeneratedArtifact,
  ResumeDocument,
  SourceOverride,
  UtcTimestamp,
  VersionSnapshot,
} from '../core';
import {
  applyStorageMigrations,
  DB_SCHEMA_VERSION,
  DB_STORE_SCHEMAS,
  openAndMigrateDatabase,
  STORAGE_MIGRATIONS,
  type StorageMigrationStep,
  type StoreName,
} from './migrations';

export { DB_SCHEMA_VERSION, DB_STORE_SCHEMAS, STORAGE_MIGRATIONS };
export type { StorageMigrationStep, StoreName };

export const DB_NAME = 'resumeforge';

export interface StoredArtifactRecord extends GeneratedArtifact {
  readonly pdfBytes: Uint8Array;
}

export interface DraftRecord {
  readonly resumeId: EntityId;
  readonly payload: ResumeDocument;
  readonly baseRevision: number;
  readonly customSourceDraft?: string | undefined;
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
  readonly migrations?: ReadonlyArray<StorageMigrationStep>;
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
    applyStorageMigrations(this, options.migrations ?? STORAGE_MIGRATIONS);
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
      readonly kind: 'unavailable' | 'incompatible_future_db' | 'open_failed';
      readonly message: string;
      readonly supportedVersion?: number;
    };

export async function checkStorageHealth(db?: ResumeForgeDatabase): Promise<StorageHealthResult> {
  if (!db && typeof globalThis.indexedDB === 'undefined') {
    return {
      ok: false,
      kind: 'unavailable',
      message: 'IndexedDB is not available in this browser environment.',
    };
  }

  const target = db ?? getDefaultDatabase();
  const result = await openAndMigrateDatabase(target, DB_SCHEMA_VERSION);
  if (result.ok) {
    return result;
  }
  if (result.kind === 'incompatible_future_db') {
    return {
      ok: false,
      kind: 'incompatible_future_db',
      supportedVersion: result.supportedVersion,
      message: result.message,
    };
  }
  return {
    ok: false,
    kind: 'open_failed',
    message: result.message,
  };
}
