import type {
  BackupParseErrorCode,
  BackupScope,
  RestoreMode,
  RestorePreviewSummary,
} from '../../modules/backup';

/**
 * Maps internal backup parser error codes into plain-language messages that
 * explain both what is wrong with the selected file and what a valid backup
 * file looks like (RF-236).
 */
export function formatBackupParseError(code: BackupParseErrorCode): string {
  switch (code) {
    case 'INVALID_JSON':
      return 'This file is empty or not readable JSON. Choose a valid .json backup file exported from ResumeForge.';
    case 'INVALID_UTF8':
      return 'This file is not a valid text backup (it may be a PDF, Word document, or binary file). Choose a .json backup file exported from ResumeForge.';
    case 'UNSUPPORTED_FORMAT':
      return 'This JSON file is not a ResumeForge backup. Choose a .json backup file exported from Settings or from a resume’s Export backup button.';
    case 'FUTURE_OR_UNSUPPORTED_VERSION':
      return 'This backup was created by a newer or unsupported version of ResumeForge. Update the app before restoring it.';
    case 'OVERSIZED_BACKUP':
      return 'This backup file is too large to restore safely in the browser (maximum 25 MB). Export a smaller backup and try again.';
    case 'PROTOTYPE_POLLUTION_KEY':
      return 'This file contains unsafe keys and was blocked for your security. Only restore trusted .json backups exported from ResumeForge.';
    case 'PAYLOAD_HASH_MISMATCH':
      return 'This backup file looks modified or incomplete (its integrity check failed). Choose an unmodified .json backup exported from ResumeForge.';
    case 'SCHEMA_VALIDATION_FAILED':
    case 'INVALID_ARTIFACT_BASE64':
      return 'This backup file is missing required resume data or has corrupted content. Choose an unmodified .json backup exported from ResumeForge.';
  }
}

export function formatBackupScopeLabel(scope: BackupScope): string {
  switch (scope) {
    case 'full-backup':
      return 'Full backup';
    case 'single-resume':
      return 'Single resume backup';
  }
}

/**
 * Summarises exactly what will be added, kept, replaced, or erased for a given
 * restore mode so the user can review the impact before confirming (RF-236).
 */
export function describeRestoreModeImpact(
  preview: RestorePreviewSummary,
  mode: RestoreMode,
): string {
  const { resumes, newResumes, conflictingResumes } = preview.counts;
  const existing = preview.existingResumeCount;

  switch (mode) {
    case 'merge-keep-existing':
      return `Will add ${newResumes} new resume(s), keep ${conflictingResumes} existing local copy(ies) unchanged, and erase nothing.`;
    case 'merge-overwrite-conflicts':
      return `Will add ${newResumes} new resume(s), replace ${conflictingResumes} conflicting local resume(s) with the backup copies, and keep all other local resumes.`;
    case 'replace-all':
      return `Will erase all ${existing} resume(s) currently stored in this browser and replace them with the ${resumes} resume(s) from this backup.`;
  }
}
