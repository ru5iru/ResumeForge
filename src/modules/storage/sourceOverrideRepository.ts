import {
  nowUtcTimestamp,
  sourceOverrideSchema,
  type Sha256Hex,
  type SourceOverride,
} from '../core';
import { DB_SCHEMA_VERSION, getDefaultDatabase, type ResumeForgeDatabase } from './db';
import { openAndMigrateDatabase } from './migrations';
import { mapStorageError, type StorageResult } from './resumeRepository';

export interface SaveSourceOverrideInput {
  readonly resumeId: string;
  readonly source: string;
  readonly baseRevision: number;
  readonly baseHash: Sha256Hex;
}

export interface SourceOverrideRepository {
  getOverride(resumeId: string): Promise<StorageResult<SourceOverride | null>>;
  saveOverride(input: SaveSourceOverrideInput): Promise<StorageResult<SourceOverride>>;
  clearOverride(resumeId: string): Promise<StorageResult<void>>;
}

async function openReadyDatabase(
  target: ResumeForgeDatabase,
): Promise<StorageResult<ResumeForgeDatabase>> {
  const openResult = await openAndMigrateDatabase(target, DB_SCHEMA_VERSION);
  if (!openResult.ok) {
    return {
      ok: false,
      error: {
        kind: 'storage',
        message: openResult.message,
      },
    };
  }
  return { ok: true, value: target };
}

/**
 * Persists detached custom LaTeX source overrides in the dedicated `sourceOverrides`
 * store. By design, saving or clearing arbitrary TeX NEVER mutates structured `resumes` records.
 */
export function createSourceOverrideRepository(db?: ResumeForgeDatabase): SourceOverrideRepository {
  const resolveDb = () => db ?? getDefaultDatabase();

  return {
    async getOverride(resumeId: string): Promise<StorageResult<SourceOverride | null>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        const record = await target.sourceOverrides.get(resumeId);
        if (!record) {
          return { ok: true, value: null };
        }
        const parsed = sourceOverrideSchema.safeParse(record);
        if (!parsed.success) {
          return {
            ok: false,
            error: {
              kind: 'invalid',
              message: 'Stored custom LaTeX override failed schema validation.',
              issues: parsed.error.issues.map((issue) => ({
                path: issue.path.join('.'),
                message: issue.message,
              })),
            },
          };
        }
        return { ok: true, value: parsed.data };
      } catch (err) {
        return { ok: false, error: mapStorageError(err) };
      }
    },

    async saveOverride(input: SaveSourceOverrideInput): Promise<StorageResult<SourceOverride>> {
      const candidate: SourceOverride = {
        resumeId: input.resumeId,
        mode: 'custom',
        detached: true,
        source: input.source,
        baseRevision: input.baseRevision,
        baseHash: input.baseHash,
        updatedAt: nowUtcTimestamp(),
      };

      const parsed = sourceOverrideSchema.safeParse(candidate);
      if (!parsed.success) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Custom LaTeX override failed validation.',
            issues: parsed.error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          },
        };
      }

      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction(
          'rw',
          [target.resumes, target.sourceOverrides],
          async () => {
            const existingResume = await target.resumes.get(input.resumeId);
            if (!existingResume) {
              return {
                ok: false,
                error: {
                  kind: 'not_found',
                  message: 'Resume record was not found.',
                },
              };
            }

            // Write ONLY to sourceOverrides — structured resume data is never mutated.
            await target.sourceOverrides.put(parsed.data);
            return { ok: true, value: parsed.data };
          },
        );
      } catch (err) {
        return { ok: false, error: mapStorageError(err) };
      }
    },

    async clearOverride(resumeId: string): Promise<StorageResult<void>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        await target.sourceOverrides.delete(resumeId);
        return { ok: true, value: undefined };
      } catch (err) {
        return { ok: false, error: mapStorageError(err) };
      }
    },
  };
}

export const sourceOverrideRepository: SourceOverrideRepository = createSourceOverrideRepository();
