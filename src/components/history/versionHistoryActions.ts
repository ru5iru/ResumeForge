import {
  formatLocalTimestamp,
  type ResumeDocument,
  type VersionSnapshot,
} from '../../modules/core';
import { resumeRepository, versionRepository, type StorageResult } from '../../modules/storage';

export interface VersionHistoryDeps {
  readonly getResume: (id: string) => Promise<StorageResult<ResumeDocument>>;
  readonly createSnapshot: (input: {
    readonly resumeId: string;
    readonly sourceMode: 'generated' | 'custom';
    readonly label?: string;
  }) => Promise<StorageResult<VersionSnapshot>>;
  readonly getSnapshot: (id: string) => Promise<StorageResult<VersionSnapshot>>;
  readonly restoreSnapshot: (
    snapshotId: string,
    expectedRevision: number,
  ) => Promise<StorageResult<ResumeDocument>>;
}

const DEFAULT_DEPS: VersionHistoryDeps = {
  getResume: (id) => resumeRepository.get(id),
  createSnapshot: (input) => versionRepository.createSnapshot(input),
  getSnapshot: (id) => versionRepository.getSnapshot(id),
  restoreSnapshot: (id, rev) => versionRepository.restoreSnapshot(id, rev),
};

export type VersionActionOutcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

export const MAX_VERSION_LABEL_LENGTH = 120;

export function validateVersionLabel(raw: string): VersionActionOutcome<string | undefined> {
  const label = raw.trim();
  if (label.length > MAX_VERSION_LABEL_LENGTH) {
    return {
      ok: false,
      message: `Use at most ${MAX_VERSION_LABEL_LENGTH} characters (currently ${label.length}).`,
    };
  }
  if (/[\p{Cc}]/u.test(label)) {
    return { ok: false, message: 'Remove line breaks and other control characters.' };
  }
  return { ok: true, value: label.length > 0 ? label : undefined };
}

/** Saves the stored (already autosaved) resume as a named snapshot. */
export async function saveVersionSnapshot(
  resumeId: string,
  rawLabel: string,
  sourceMode: 'generated' | 'custom',
  deps: VersionHistoryDeps = DEFAULT_DEPS,
): Promise<VersionActionOutcome<VersionSnapshot>> {
  const label = validateVersionLabel(rawLabel);
  if (!label.ok) return label;
  const result = await deps.createSnapshot({
    resumeId,
    sourceMode,
    ...(label.value !== undefined ? { label: label.value } : {}),
  });
  return result.ok
    ? { ok: true, value: result.value }
    : { ok: false, message: `Could not save a version: ${result.error.message}` };
}

/**
 * Restores a snapshot as a new revision. The current saved content is snapshotted first, so the
 * state that is replaced can always be brought back; if that safety snapshot fails, nothing changes.
 */
export async function restoreVersionSnapshot(
  resumeId: string,
  snapshotId: string,
  sourceMode: 'generated' | 'custom',
  deps: VersionHistoryDeps = DEFAULT_DEPS,
): Promise<VersionActionOutcome<ResumeDocument>> {
  const current = await deps.getResume(resumeId);
  if (!current.ok) {
    return { ok: false, message: `Could not read the current resume: ${current.error.message}` };
  }
  const target = await deps.getSnapshot(snapshotId);
  if (!target.ok) {
    return { ok: false, message: `Could not read that version: ${target.error.message}` };
  }
  if (target.value.resumeId !== resumeId) {
    return { ok: false, message: 'That version belongs to a different resume.' };
  }

  const safety = await deps.createSnapshot({
    resumeId,
    sourceMode,
    label: `Before restoring the version from ${formatLocalTimestamp(target.value.createdAt)}`,
  });
  if (!safety.ok) {
    return {
      ok: false,
      message: `Nothing was restored because your current content could not be saved first: ${safety.error.message}`,
    };
  }

  const restored = await deps.restoreSnapshot(snapshotId, current.value.revision);
  return restored.ok
    ? { ok: true, value: restored.value }
    : { ok: false, message: `Restore failed: ${restored.error.message}` };
}
