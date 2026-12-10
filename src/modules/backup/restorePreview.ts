import type { ResumeDocument } from '../core';
import type { BackupEnvelope, BackupScope } from './backupEnvelope';

export type RestoreMode = 'merge-keep-existing' | 'merge-overwrite-conflicts' | 'replace-all';

export interface ResumeRestoreConflict {
  readonly resumeId: string;
  readonly incomingTitle: string;
  readonly existingTitle: string;
  readonly incomingRevision: number;
  readonly existingRevision: number;
  readonly incomingUpdatedAt: string;
  readonly existingUpdatedAt: string;
}

export interface RestorePreviewCounts {
  readonly resumes: number;
  readonly newResumes: number;
  readonly conflictingResumes: number;
  readonly sourceOverrides: number;
  readonly versions: number;
  readonly artifacts: number;
  readonly omittedArtifacts: number;
  readonly preferences: number;
}

export interface RestorePreviewSummary {
  readonly backupId: string;
  readonly scope: BackupScope;
  readonly exportedAt: string;
  readonly plaintextWarning: string;
  readonly counts: RestorePreviewCounts;
  readonly conflicts: readonly ResumeRestoreConflict[];
  readonly existingResumeCount: number;
  readonly recommendedMode: RestoreMode;
  readonly requiresExplicitConfirmation: true;
}

/**
 * Pure read-only restore preview generator. Inspects incoming backup records
 * against current local resumes to compute exact counts and ID conflicts
 * without modifying any local data.
 */
export function buildRestorePreview(
  envelope: BackupEnvelope,
  existingResumes: readonly ResumeDocument[],
): RestorePreviewSummary {
  const existingById = new Map<string, ResumeDocument>();
  for (const existing of existingResumes) {
    existingById.set(existing.id, existing);
  }

  const conflicts: ResumeRestoreConflict[] = [];
  let newResumes = 0;

  for (const incoming of envelope.payload.resumes) {
    const match = existingById.get(incoming.id);
    if (match) {
      conflicts.push({
        resumeId: incoming.id,
        incomingTitle: incoming.title,
        existingTitle: match.title,
        incomingRevision: incoming.revision,
        existingRevision: match.revision,
        incomingUpdatedAt: incoming.updatedAt,
        existingUpdatedAt: match.updatedAt,
      });
    } else {
      newResumes += 1;
    }
  }

  return {
    backupId: envelope.backupId,
    scope: envelope.scope,
    exportedAt: envelope.exportedAt,
    plaintextWarning: envelope.plaintextWarning,
    counts: {
      resumes: envelope.payload.resumes.length,
      newResumes,
      conflictingResumes: conflicts.length,
      sourceOverrides: envelope.payload.sourceOverrides.length,
      versions: envelope.payload.versions.length,
      artifacts: envelope.payload.artifacts.length,
      omittedArtifacts: envelope.omittedArtifactCount,
      preferences: envelope.payload.preferences.length,
    },
    conflicts,
    existingResumeCount: existingResumes.length,
    recommendedMode: 'merge-keep-existing',
    requiresExplicitConfirmation: true,
  };
}

/**
 * Hard confirmation guard: no restore write may proceed until a mode is chosen
 * AND the user has explicitly confirmed the operation.
 */
export function canExecuteRestore(
  preview: RestorePreviewSummary | null,
  selectedMode: RestoreMode | null,
  explicitConfirmation: boolean,
): boolean {
  return preview !== null && selectedMode !== null && explicitConfirmation === true;
}
