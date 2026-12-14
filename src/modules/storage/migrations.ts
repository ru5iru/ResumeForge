import type Dexie from 'dexie';
import type { Transaction } from 'dexie';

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

export interface StorageMigrationStep {
  readonly version: number;
  readonly description: string;
  readonly stores: Readonly<Record<string, string | null>>;
  readonly upgrade?: (tx: Transaction) => Promise<void> | void;
}

export const STORAGE_MIGRATIONS: ReadonlyArray<StorageMigrationStep> = [
  {
    version: 1,
    description:
      'Initial v1 schema with resumes, sourceOverrides, versions, artifacts, drafts, and preferences stores.',
    stores: { ...DB_STORE_SCHEMAS },
  },
];

export function validateMigrationRegistry(steps: ReadonlyArray<StorageMigrationStep>): void {
  if (steps.length === 0) {
    throw new Error('Storage migration registry must contain at least one version step');
  }
  let previousVersion = 0;
  for (const step of steps) {
    if (!Number.isInteger(step.version) || step.version <= 0) {
      throw new Error(`Invalid storage migration version: ${String(step.version)}`);
    }
    if (step.version <= previousVersion) {
      throw new Error(
        `Storage migration versions must strictly increase (${step.version} after ${previousVersion})`,
      );
    }
    if (step.description.trim().length === 0) {
      throw new Error(`Storage migration v${step.version} must include a description`);
    }
    previousVersion = step.version;
  }
}

export function applyStorageMigrations(
  db: Dexie,
  steps: ReadonlyArray<StorageMigrationStep> = STORAGE_MIGRATIONS,
): void {
  validateMigrationRegistry(steps);
  for (const step of steps) {
    const versionSpec = db.version(step.version).stores({ ...step.stores });
    if (step.upgrade) {
      versionSpec.upgrade(step.upgrade);
    }
  }
}

export type MigrationOpenResult =
  | {
      readonly ok: true;
      readonly dbName: string;
      readonly dbVersion: number;
      readonly stores: ReadonlyArray<string>;
    }
  | {
      readonly ok: false;
      readonly kind: 'incompatible_future_db';
      readonly supportedVersion: number;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly kind: 'open_failed';
      readonly message: string;
    };

function isVersionDowngradeError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const candidate = error as { name?: unknown; inner?: { name?: unknown } };
  return candidate.name === 'VersionError' || candidate.inner?.name === 'VersionError';
}

async function readExistingNativeDbVersion(
  idbFactory: IDBFactory | undefined,
  dbName: string,
): Promise<number | null> {
  if (!idbFactory || typeof idbFactory.databases !== 'function') {
    return null;
  }
  try {
    const entries = await idbFactory.databases();
    const match = entries.find((entry) => entry.name === dbName);
    return match && typeof match.version === 'number' ? match.version : null;
  } catch {
    return null;
  }
}

/**
 * Safely opens and runs pending Dexie migrations up to `maxSupportedVersion`.
 * Checks existing native IndexedDB version BEFORE calling `db.open()` so Dexie
 * never auto-bumps or mutates a database created by a newer release.
 */
export async function openAndMigrateDatabase(
  db: Dexie,
  maxSupportedVersion: number = DB_SCHEMA_VERSION,
  idbFactory?: IDBFactory,
): Promise<MigrationOpenResult> {
  const effectiveIdb =
    idbFactory ??
    (db as unknown as { _deps?: { indexedDB?: IDBFactory } })._deps?.indexedDB ??
    (typeof globalThis.indexedDB !== 'undefined' ? globalThis.indexedDB : undefined);

  // Dexie maps db.version(N) to native IndexedDB version N * 10.
  const maxNativeVersion = maxSupportedVersion * 10;
  const existingNativeVersion = await readExistingNativeDbVersion(effectiveIdb, db.name);
  if (existingNativeVersion !== null && existingNativeVersion > maxNativeVersion) {
    return {
      ok: false,
      kind: 'incompatible_future_db',
      supportedVersion: maxSupportedVersion,
      message: `Local database was created by a newer version of ResumeForge (native version ${existingNativeVersion} > supported ${maxNativeVersion}).`,
    };
  }

  try {
    await db.open();
    if (db.verno > maxSupportedVersion) {
      db.close();
      return {
        ok: false,
        kind: 'incompatible_future_db',
        supportedVersion: maxSupportedVersion,
        message: `Local database version ${db.verno} is newer than supported version ${maxSupportedVersion}.`,
      };
    }

    return {
      ok: true,
      dbName: db.name,
      dbVersion: db.verno,
      stores: db.tables.map((table) => table.name).sort(),
    };
  } catch (error) {
    db.close();
    if (isVersionDowngradeError(error)) {
      return {
        ok: false,
        kind: 'incompatible_future_db',
        supportedVersion: maxSupportedVersion,
        message: `Local database was created by a newer version of ResumeForge (supported DB version: ${maxSupportedVersion}).`,
      };
    }
    return {
      ok: false,
      kind: 'open_failed',
      message:
        'Saving is turned off because this browser is blocking site storage. Open a regular window or allow site data in your browser settings.',
    };
  }
}
