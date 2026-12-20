import { hasValidPdfHeader } from '../compiler';
import {
  resumeDocumentSchema,
  sourceOverrideSchema,
  versionSnapshotSchema,
  type ResumeDocument,
} from '../core';
import {
  DB_SCHEMA_VERSION,
  getDefaultDatabase,
  type ResumeForgeDatabase,
  type StoredArtifactRecord,
} from '../storage/db';
import { openAndMigrateDatabase } from '../storage/migrations';
import {
  backupEnvelopeSchema,
  backupPreferenceSchema,
  type BackupEnvelope,
} from './backupEnvelope';
import type { RestoreMode } from './restorePreview';

export interface RestoreExecutionInput {
  readonly envelope: BackupEnvelope;
  readonly decodedArtifacts: readonly StoredArtifactRecord[];
  readonly mode: RestoreMode;
  readonly explicitConfirmation: boolean;
  readonly db?: ResumeForgeDatabase;
}

export interface RestoreAppliedCounts {
  readonly resumesWritten: number;
  readonly resumesSkipped: number;
  readonly overridesWritten: number;
  readonly versionsWritten: number;
  readonly artifactsWritten: number;
  readonly preferencesWritten: number;
}

export type RestoreExecutionResult =
  | { readonly ok: true; readonly applied: RestoreAppliedCounts }
  | {
      readonly ok: false;
      readonly code: 'NOT_CONFIRMED' | 'VALIDATION_FAILED' | 'STORAGE_ERROR';
      readonly message: string;
    };

function validateBackupRowsBeforeWrite(
  envelope: BackupEnvelope,
  decodedArtifacts: readonly StoredArtifactRecord[],
): string | null {
  const envParsed = backupEnvelopeSchema.safeParse(envelope);
  if (!envParsed.success) {
    return 'Backup envelope failed schema validation before restore.';
  }

  const resumeIds = new Set<string>();
  for (const resume of envParsed.data.payload.resumes) {
    if (!resumeDocumentSchema.safeParse(resume).success) {
      return `Resume ${resume.id} failed schema validation.`;
    }
    if (resumeIds.has(resume.id)) {
      return `Backup contains duplicate resume ID ${resume.id}.`;
    }
    resumeIds.add(resume.id);
  }

  for (const override of envParsed.data.payload.sourceOverrides) {
    if (!sourceOverrideSchema.safeParse(override).success) {
      return `Source override for ${override.resumeId} failed schema validation.`;
    }
    if (!resumeIds.has(override.resumeId)) {
      return `Source override references missing resume ID ${override.resumeId}.`;
    }
  }

  for (const version of envParsed.data.payload.versions) {
    if (!versionSnapshotSchema.safeParse(version).success) {
      return `Version snapshot ${version.id} failed schema validation.`;
    }
    if (!resumeIds.has(version.resumeId)) {
      return `Version snapshot ${version.id} references missing resume ID ${version.resumeId}.`;
    }
  }

  for (const pref of envParsed.data.payload.preferences) {
    if (!backupPreferenceSchema.safeParse(pref).success) {
      return `Preference "${pref.key}" failed schema validation.`;
    }
  }

  for (const art of decodedArtifacts) {
    if (art.pdfBytes.byteLength !== art.pdfByteLength || !hasValidPdfHeader(art.pdfBytes)) {
      return `Decoded artifact ${art.id} failed PDF header or byte-length verification.`;
    }
    if (!resumeIds.has(art.resumeId)) {
      return `Artifact ${art.id} references missing resume ID ${art.resumeId}.`;
    }
  }

  return null;
}

function sanitizeVariantLink(
  resume: ResumeDocument,
  validParentIds: ReadonlySet<string>,
): ResumeDocument {
  const copy = structuredClone(resume);
  if (copy.variantOf && (!validParentIds.has(copy.variantOf) || copy.variantOf === copy.id)) {
    delete (copy as { variantOf?: string }).variantOf;
  }
  return copy;
}

/**
 * Validates every incoming row up front, then executes an atomic single-transaction
 * restore across all ResumeForge IndexedDB stores. Any validation error or
 * mid-restore storage failure rolls back cleanly, leaving previous data intact.
 */
export async function executeTransactionalRestore(
  input: RestoreExecutionInput,
): Promise<RestoreExecutionResult> {
  if (input.explicitConfirmation !== true) {
    return {
      ok: false,
      code: 'NOT_CONFIRMED',
      message: 'Restore cannot execute without explicit user confirmation.',
    };
  }

  const validationError = validateBackupRowsBeforeWrite(input.envelope, input.decodedArtifacts);
  if (validationError) {
    return {
      ok: false,
      code: 'VALIDATION_FAILED',
      message: validationError,
    };
  }

  const target = input.db ?? getDefaultDatabase();
  const openResult = await openAndMigrateDatabase(target, DB_SCHEMA_VERSION);
  if (!openResult.ok) {
    return {
      ok: false,
      code: 'STORAGE_ERROR',
      message: openResult.message,
    };
  }

  const { resumes, sourceOverrides, versions, preferences } = input.envelope.payload;

  try {
    const applied = await target.transaction(
      'rw',
      [
        target.resumes,
        target.sourceOverrides,
        target.versions,
        target.artifacts,
        target.drafts,
        target.preferences,
      ],
      async () => {
        let resumesWritten = 0;
        let resumesSkipped = 0;
        let overridesWritten = 0;
        let versionsWritten = 0;
        let artifactsWritten = 0;
        let preferencesWritten = 0;

        if (input.mode === 'replace-all') {
          await target.resumes.clear();
          await target.sourceOverrides.clear();
          await target.versions.clear();
          await target.artifacts.clear();
          await target.drafts.clear();
          await target.preferences.clear();

          const replaceValidIds = new Set<string>(resumes.map((r) => r.id));
          for (const resume of resumes) {
            await target.resumes.put(sanitizeVariantLink(resume, replaceValidIds));
            resumesWritten += 1;
          }
          for (const override of sourceOverrides) {
            await target.sourceOverrides.put(structuredClone(override));
            overridesWritten += 1;
          }
          for (const version of versions) {
            await target.versions.put(structuredClone(version));
            versionsWritten += 1;
          }
          for (const art of input.decodedArtifacts) {
            await target.artifacts.put({ ...structuredClone(art), pdfBytes: art.pdfBytes.slice() });
            artifactsWritten += 1;
          }
          for (const pref of preferences) {
            await target.preferences.put(structuredClone(pref));
            preferencesWritten += 1;
          }
        } else if (input.mode === 'merge-keep-existing') {
          const existingIds = new Set<string>(
            (await target.resumes.toArray()).map((existing) => existing.id),
          );
          const resultingIds = new Set<string>([...existingIds, ...resumes.map((r) => r.id)]);
          const skippedResumeIds = new Set<string>();

          for (const resume of resumes) {
            if (existingIds.has(resume.id)) {
              resumesSkipped += 1;
              skippedResumeIds.add(resume.id);
            } else {
              await target.resumes.put(sanitizeVariantLink(resume, resultingIds));
              resumesWritten += 1;
            }
          }

          for (const override of sourceOverrides) {
            if (!skippedResumeIds.has(override.resumeId)) {
              await target.sourceOverrides.put(structuredClone(override));
              overridesWritten += 1;
            }
          }

          for (const version of versions) {
            if (!skippedResumeIds.has(version.resumeId)) {
              const exists = await target.versions.get(version.id);
              if (!exists) {
                await target.versions.put(structuredClone(version));
                versionsWritten += 1;
              }
            }
          }

          for (const art of input.decodedArtifacts) {
            if (!skippedResumeIds.has(art.resumeId)) {
              const exists = await target.artifacts.get(art.id);
              if (!exists) {
                await target.artifacts.put({
                  ...structuredClone(art),
                  pdfBytes: art.pdfBytes.slice(),
                });
                artifactsWritten += 1;
              }
            }
          }

          for (const pref of preferences) {
            const exists = await target.preferences.get(pref.key);
            if (!exists) {
              await target.preferences.put(structuredClone(pref));
              preferencesWritten += 1;
            }
          }
        } else {
          // merge-overwrite-conflicts
          const existingIds = new Set<string>(
            (await target.resumes.toArray()).map((existing) => existing.id),
          );
          const resultingIds = new Set<string>([...existingIds, ...resumes.map((r) => r.id)]);
          for (const resume of resumes) {
            // An overwritten resume must match the backup, so local custom LaTeX, drafts
            // and compiled PDFs of the replaced copy go with it (RF-254).
            await target.sourceOverrides.delete(resume.id);
            await target.drafts.delete(resume.id);
            await target.artifacts.where('resumeId').equals(resume.id).delete();
            await target.resumes.put(sanitizeVariantLink(resume, resultingIds));
            resumesWritten += 1;
          }
          for (const override of sourceOverrides) {
            await target.sourceOverrides.put(structuredClone(override));
            overridesWritten += 1;
          }
          for (const version of versions) {
            await target.versions.put(structuredClone(version));
            versionsWritten += 1;
          }
          for (const art of input.decodedArtifacts) {
            await target.artifacts.put({ ...structuredClone(art), pdfBytes: art.pdfBytes.slice() });
            artifactsWritten += 1;
          }
          for (const pref of preferences) {
            await target.preferences.put(structuredClone(pref));
            preferencesWritten += 1;
          }
        }

        return {
          resumesWritten,
          resumesSkipped,
          overridesWritten,
          versionsWritten,
          artifactsWritten,
          preferencesWritten,
        };
      },
    );

    return { ok: true, applied };
  } catch (err) {
    return {
      ok: false,
      code: 'STORAGE_ERROR',
      message: `Atomic restore failed and rolled back cleanly: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
