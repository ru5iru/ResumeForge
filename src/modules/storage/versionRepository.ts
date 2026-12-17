import {
  createId,
  nowUtcTimestamp,
  parseResumeDocument,
  RESUME_SCHEMA_VERSION,
  versionSnapshotSchema,
  type ResumeDocument,
  type SourceMode,
  type VersionSnapshot,
} from '../core';
import { DB_SCHEMA_VERSION, getDefaultDatabase, type ResumeForgeDatabase } from './db';
import { openAndMigrateDatabase } from './migrations';
import { mapStorageError, type StorageResult } from './resumeRepository';

export interface CreateSnapshotInput {
  readonly resumeId: string;
  readonly sourceMode: SourceMode;
  readonly artifactId?: string;
  readonly label?: string;
}

export interface VersionRepository {
  createSnapshot(input: CreateSnapshotInput): Promise<StorageResult<VersionSnapshot>>;
  getSnapshot(snapshotId: string): Promise<StorageResult<VersionSnapshot>>;
  listSnapshots(resumeId: string): Promise<StorageResult<VersionSnapshot[]>>;
  restoreSnapshot(
    snapshotId: string,
    expectedRevision: number,
  ): Promise<StorageResult<ResumeDocument>>;
}

function compareStringsAsc(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function compareSnapshotsDesc(a: VersionSnapshot, b: VersionSnapshot): number {
  const createdOrder = compareStringsAsc(b.createdAt, a.createdAt);
  if (createdOrder !== 0) {
    return createdOrder;
  }
  if (b.revision !== a.revision) {
    return b.revision - a.revision;
  }
  return compareStringsAsc(a.id, b.id);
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

export function createVersionRepository(db?: ResumeForgeDatabase): VersionRepository {
  const resolveDb = () => db ?? getDefaultDatabase();

  return {
    async createSnapshot(input: CreateSnapshotInput): Promise<StorageResult<VersionSnapshot>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction(
          'rw',
          [target.resumes, target.versions, target.sourceOverrides],
          async () => {
            const existing = await target.resumes.get(input.resumeId);
            if (!existing) {
              return {
                ok: false,
                error: {
                  kind: 'not_found',
                  message: 'Resume record was not found.',
                },
              };
            }

            const existingParsed = parseResumeDocument(existing);
            if (!existingParsed.ok) {
              return {
                ok: false,
                error: {
                  kind: 'invalid',
                  message: 'Stored resume record failed validation.',
                  ...(existingParsed.kind === 'invalid' ? { issues: existingParsed.issues } : {}),
                },
              };
            }

            const current = existingParsed.value;
            const override = await target.sourceOverrides.get(current.id);
            const candidate = {
              id: createId(),
              resumeId: current.id,
              revision: current.revision,
              sourceMode: input.sourceMode,
              ...(input.artifactId !== undefined ? { artifactId: input.artifactId } : {}),
              ...(input.label !== undefined ? { label: input.label } : {}),
              createdAt: nowUtcTimestamp(),
              document: structuredClone(current),
              ...(override
                ? {
                    customSource: {
                      source: override.source,
                      baseRevision: override.baseRevision,
                      baseHash: override.baseHash,
                    },
                  }
                : {}),
            };

            const parsed = versionSnapshotSchema.safeParse(candidate);
            if (!parsed.success) {
              return {
                ok: false,
                error: {
                  kind: 'invalid',
                  message: 'Version snapshot failed validation before storage.',
                },
              };
            }

            await target.versions.add(parsed.data);
            return {
              ok: true,
              value: structuredClone(parsed.data),
            };
          },
        );
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async getSnapshot(snapshotId: string): Promise<StorageResult<VersionSnapshot>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        const record = await dbResult.value.versions.get(snapshotId);
        if (!record) {
          return {
            ok: false,
            error: {
              kind: 'not_found',
              message: 'That saved version was not found.',
            },
          };
        }

        const parsed = versionSnapshotSchema.safeParse(record);
        if (!parsed.success) {
          return {
            ok: false,
            error: {
              kind: 'invalid',
              message: 'That saved version is damaged and cannot be opened.',
            },
          };
        }

        return {
          ok: true,
          value: structuredClone(parsed.data),
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async listSnapshots(resumeId: string): Promise<StorageResult<VersionSnapshot[]>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        const rawRecords = await dbResult.value.versions
          .where('resumeId')
          .equals(resumeId)
          .toArray();
        const validated: VersionSnapshot[] = [];

        for (const record of rawRecords) {
          const parsed = versionSnapshotSchema.safeParse(record);
          if (!parsed.success) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'One or more stored version snapshots failed validation.',
              },
            };
          }
          validated.push(structuredClone(parsed.data));
        }

        validated.sort(compareSnapshotsDesc);
        return {
          ok: true,
          value: validated,
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async restoreSnapshot(
      snapshotId: string,
      expectedRevision: number,
    ): Promise<StorageResult<ResumeDocument>> {
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Expected revision must be a positive integer.',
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
          [target.resumes, target.versions, target.sourceOverrides],
          async () => {
            const snapshotRaw = await target.versions.get(snapshotId);
            if (!snapshotRaw) {
              return {
                ok: false,
                error: {
                  kind: 'not_found',
                  message: 'That saved version was not found.',
                },
              };
            }

            const snapshotParsed = versionSnapshotSchema.safeParse(snapshotRaw);
            if (!snapshotParsed.success) {
              return {
                ok: false,
                error: {
                  kind: 'invalid',
                  message: 'That saved version is damaged and cannot be opened.',
                },
              };
            }
            const snapshot = snapshotParsed.data;

            const currentRaw = await target.resumes.get(snapshot.resumeId);
            if (!currentRaw) {
              return {
                ok: false,
                error: {
                  kind: 'not_found',
                  message: 'Target resume record was not found.',
                },
              };
            }

            const currentParsed = parseResumeDocument(currentRaw);
            if (!currentParsed.ok) {
              return {
                ok: false,
                error: {
                  kind: 'invalid',
                  message: 'Stored resume record failed validation.',
                  ...(currentParsed.kind === 'invalid' ? { issues: currentParsed.issues } : {}),
                },
              };
            }
            const current = currentParsed.value;

            if (current.revision !== expectedRevision) {
              return {
                ok: false,
                error: {
                  kind: 'conflict',
                  message:
                    'Resume was modified in another session or tab. Reload before restoring a version.',
                  currentRevision: current.revision,
                },
              };
            }

            const now = nowUtcTimestamp();
            const nextUpdatedAt = now >= current.updatedAt ? now : current.updatedAt;
            const restoredCandidate = {
              ...structuredClone(snapshot.document),
              schemaVersion: RESUME_SCHEMA_VERSION,
              id: current.id,
              revision: current.revision + 1,
              createdAt: current.createdAt,
              updatedAt: nextUpdatedAt,
            };

            const restoredParsed = parseResumeDocument(restoredCandidate);
            if (!restoredParsed.ok) {
              return {
                ok: false,
                error: {
                  kind: 'invalid',
                  message: 'Restored resume document failed validation before storage.',
                  ...(restoredParsed.kind === 'invalid' ? { issues: restoredParsed.issues } : {}),
                },
              };
            }

            await target.resumes.put(restoredParsed.value);
            if (snapshot.customSource) {
              await target.sourceOverrides.put({
                resumeId: current.id,
                mode: 'custom',
                detached: true,
                ...snapshot.customSource,
                updatedAt: nextUpdatedAt,
              });
            }
            return {
              ok: true,
              value: structuredClone(restoredParsed.value),
            };
          },
        );
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },
  };
}

export const versionRepository: VersionRepository = createVersionRepository();
