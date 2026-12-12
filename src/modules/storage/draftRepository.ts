import {
  nowUtcTimestamp,
  parseResumeDocument,
  RESUME_SCHEMA_VERSION,
  type ResumeDocument,
} from '../core';
import {
  DB_SCHEMA_VERSION,
  getDefaultDatabase,
  type DraftRecord,
  type ResumeForgeDatabase,
} from './db';
import { openAndMigrateDatabase } from './migrations';
import { mapStorageError, type StorageResult } from './resumeRepository';

export interface SaveDraftInput {
  readonly resumeId: string;
  readonly payload: ResumeDocument;
  readonly baseRevision: number;
}

export type DraftRecoveryDecision =
  | { readonly status: 'none' }
  | {
      readonly status: 'recoverable';
      readonly draft: DraftRecord;
      readonly savedDocument: ResumeDocument;
    }
  | {
      readonly status: 'stale_draft';
      readonly draft: DraftRecord;
      readonly savedDocument: ResumeDocument;
    };

export interface SaveCustomSourceDraftInput {
  readonly resumeId: string;
  readonly payload: ResumeDocument;
  readonly baseRevision: number;
  readonly customSource: string;
}

export interface CustomSourceDraftRecord {
  readonly resumeId: string;
  readonly customSource: string;
  readonly updatedAt: string;
}

export interface DraftRepository {
  saveDraft(input: SaveDraftInput): Promise<StorageResult<DraftRecord>>;
  getDraft(resumeId: string): Promise<StorageResult<DraftRecord | null>>;
  clearDraft(resumeId: string): Promise<StorageResult<void>>;
  saveCustomSourceDraft(
    input: SaveCustomSourceDraftInput,
  ): Promise<StorageResult<CustomSourceDraftRecord>>;
  getCustomSourceDraft(resumeId: string): Promise<StorageResult<CustomSourceDraftRecord | null>>;
  clearCustomSourceDraft(resumeId: string): Promise<StorageResult<void>>;
  inspectRecovery(resumeId: string): Promise<StorageResult<DraftRecoveryDecision>>;
  restoreDraft(resumeId: string): Promise<StorageResult<ResumeDocument>>;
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

export function createDraftRepository(db?: ResumeForgeDatabase): DraftRepository {
  const resolveDb = () => db ?? getDefaultDatabase();

  return {
    async saveDraft(input: SaveDraftInput): Promise<StorageResult<DraftRecord>> {
      if (!Number.isInteger(input.baseRevision) || input.baseRevision < 1) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Draft baseRevision must be a positive integer.',
          },
        };
      }

      const parsedPayload = parseResumeDocument(input.payload);
      if (!parsedPayload.ok) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Draft payload failed validation before storage.',
            ...(parsedPayload.kind === 'invalid' ? { issues: parsedPayload.issues } : {}),
          },
        };
      }

      if (parsedPayload.value.id !== input.resumeId) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Draft payload.id must match resumeId.',
          },
        };
      }

      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      const record: DraftRecord = {
        resumeId: input.resumeId,
        payload: parsedPayload.value,
        baseRevision: input.baseRevision,
        updatedAt: nowUtcTimestamp(),
      };

      try {
        await dbResult.value.drafts.put(record);
        return {
          ok: true,
          value: structuredClone(record),
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async getDraft(resumeId: string): Promise<StorageResult<DraftRecord | null>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        const record = await dbResult.value.drafts.get(resumeId);
        if (!record) {
          return { ok: true, value: null };
        }

        const parsedPayload = parseResumeDocument(record.payload);
        if (!parsedPayload.ok) {
          return {
            ok: false,
            error: {
              kind: 'invalid',
              message: 'Stored draft payload failed validation.',
              ...(parsedPayload.kind === 'invalid' ? { issues: parsedPayload.issues } : {}),
            },
          };
        }

        return {
          ok: true,
          value: structuredClone({
            ...record,
            payload: parsedPayload.value,
          }),
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async clearDraft(resumeId: string): Promise<StorageResult<void>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        await dbResult.value.drafts.delete(resumeId);
        return { ok: true, value: undefined };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async inspectRecovery(resumeId: string): Promise<StorageResult<DraftRecoveryDecision>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction('r', [target.resumes, target.drafts], async () => {
          const draft = await target.drafts.get(resumeId);
          if (!draft) {
            return {
              ok: true,
              value: { status: 'none' },
            };
          }

          const parsedDraftPayload = parseResumeDocument(draft.payload);
          if (!parsedDraftPayload.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Stored draft payload failed validation.',
                ...(parsedDraftPayload.kind === 'invalid'
                  ? { issues: parsedDraftPayload.issues }
                  : {}),
              },
            };
          }

          const saved = await target.resumes.get(resumeId);
          if (!saved) {
            return {
              ok: false,
              error: {
                kind: 'not_found',
                message: 'Target resume record was not found.',
              },
            };
          }

          const parsedSaved = parseResumeDocument(saved);
          if (!parsedSaved.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Stored resume record failed validation.',
                ...(parsedSaved.kind === 'invalid' ? { issues: parsedSaved.issues } : {}),
              },
            };
          }

          const cleanDraft: DraftRecord = structuredClone({
            ...draft,
            payload: parsedDraftPayload.value,
          });
          const cleanSaved = structuredClone(parsedSaved.value);

          if (cleanSaved.revision > cleanDraft.baseRevision) {
            return {
              ok: true,
              value: {
                status: 'stale_draft',
                draft: cleanDraft,
                savedDocument: cleanSaved,
              },
            };
          }

          return {
            ok: true,
            value: {
              status: 'recoverable',
              draft: cleanDraft,
              savedDocument: cleanSaved,
            },
          };
        });
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async restoreDraft(resumeId: string): Promise<StorageResult<ResumeDocument>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction('rw', [target.resumes, target.drafts], async () => {
          const draft = await target.drafts.get(resumeId);
          if (!draft) {
            return {
              ok: false,
              error: {
                kind: 'not_found',
                message: 'Draft record was not found.',
              },
            };
          }

          const parsedDraftPayload = parseResumeDocument(draft.payload);
          if (!parsedDraftPayload.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Stored draft payload failed validation.',
                ...(parsedDraftPayload.kind === 'invalid'
                  ? { issues: parsedDraftPayload.issues }
                  : {}),
              },
            };
          }

          const saved = await target.resumes.get(resumeId);
          if (!saved) {
            return {
              ok: false,
              error: {
                kind: 'not_found',
                message: 'Target resume record was not found.',
              },
            };
          }

          const parsedSaved = parseResumeDocument(saved);
          if (!parsedSaved.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Stored resume record failed validation.',
                ...(parsedSaved.kind === 'invalid' ? { issues: parsedSaved.issues } : {}),
              },
            };
          }

          const current = parsedSaved.value;
          if (current.revision !== draft.baseRevision) {
            return {
              ok: false,
              error: {
                kind: 'conflict',
                message:
                  'A newer saved revision exists. Draft was not applied so newer work is not overwritten.',
                currentRevision: current.revision,
              },
            };
          }

          const now = nowUtcTimestamp();
          const nextUpdatedAt = now >= current.updatedAt ? now : current.updatedAt;
          const candidate = {
            ...structuredClone(parsedDraftPayload.value),
            schemaVersion: RESUME_SCHEMA_VERSION,
            id: current.id,
            revision: current.revision + 1,
            createdAt: current.createdAt,
            updatedAt: nextUpdatedAt,
          };

          const validated = parseResumeDocument(candidate);
          if (!validated.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Restored draft document failed validation before storage.',
                ...(validated.kind === 'invalid' ? { issues: validated.issues } : {}),
              },
            };
          }

          await target.resumes.put(validated.value);
          await target.drafts.delete(resumeId);

          return {
            ok: true,
            value: structuredClone(validated.value),
          };
        });
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async saveCustomSourceDraft(
      input: SaveCustomSourceDraftInput,
    ): Promise<StorageResult<CustomSourceDraftRecord>> {
      const parsedPayload = parseResumeDocument(input.payload);
      if (!parsedPayload.ok || parsedPayload.value.id !== input.resumeId) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Custom source draft payload failed validation.',
          },
        };
      }

      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      const updatedAt = nowUtcTimestamp();
      const record: DraftRecord = {
        resumeId: input.resumeId,
        payload: parsedPayload.value,
        baseRevision: Math.max(1, input.baseRevision),
        customSourceDraft: input.customSource,
        updatedAt,
      };

      try {
        await dbResult.value.drafts.put(record);
        return {
          ok: true,
          value: {
            resumeId: input.resumeId,
            customSource: input.customSource,
            updatedAt,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async getCustomSourceDraft(
      resumeId: string,
    ): Promise<StorageResult<CustomSourceDraftRecord | null>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        const record = await dbResult.value.drafts.get(resumeId);
        if (!record || typeof record.customSourceDraft !== 'string') {
          return { ok: true, value: null };
        }
        return {
          ok: true,
          value: {
            resumeId: record.resumeId,
            customSource: record.customSourceDraft,
            updatedAt: record.updatedAt,
          },
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async clearCustomSourceDraft(resumeId: string): Promise<StorageResult<void>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        await dbResult.value.drafts.delete(resumeId);
        return { ok: true, value: undefined };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },
  };
}

export const draftRepository: DraftRepository = createDraftRepository();
