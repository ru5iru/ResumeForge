import type { DownloadableFileArtifact } from '../../modules/export';
import {
  recordBackupTimestamp,
  resumeRepository,
  sourceOverrideRepository,
  versionRepository,
} from '../../modules/storage';

export type SingleResumeBackupOutcome =
  | { readonly ok: true; readonly filename: string }
  | { readonly ok: false; readonly message: string };

export interface SingleResumeBackupDeps {
  readonly getResume: typeof resumeRepository.get;
  readonly getOverride: typeof sourceOverrideRepository.getOverride;
  readonly listSnapshots: typeof versionRepository.listSnapshots;
  readonly download: (artifact: DownloadableFileArtifact) => void | Promise<void>;
}

const DEFAULT_DEPS: SingleResumeBackupDeps = {
  getResume: (id) => resumeRepository.get(id),
  getOverride: (id) => sourceOverrideRepository.getOverride(id),
  listSnapshots: (id) => versionRepository.listSnapshots(id),
  // Loaded on demand: the export module is only needed when a backup is actually downloaded.
  download: async (artifact) => {
    const { triggerBrowserFileDownload } = await import('../../modules/export');
    triggerBrowserFileDownload(artifact);
  },
};

/**
 * Reads the saved resume, its custom LaTeX override and version snapshots from local storage
 * and downloads one validated `single-resume` backup file. Reading from storage (not from
 * form state) means the file always reflects what is actually saved.
 */
export async function exportSingleResumeBackup(
  resumeId: string,
  deps: SingleResumeBackupDeps = DEFAULT_DEPS,
): Promise<SingleResumeBackupOutcome> {
  try {
    const resume = await deps.getResume(resumeId);
    if (!resume.ok) {
      return { ok: false, message: `Could not read this resume: ${resume.error.message}` };
    }
    const override = await deps.getOverride(resumeId);
    if (!override.ok) {
      return { ok: false, message: `Could not read its LaTeX source: ${override.error.message}` };
    }
    const versions = await deps.listSnapshots(resumeId);
    if (!versions.ok) {
      return { ok: false, message: `Could not read its saved versions: ${versions.error.message}` };
    }

    const { buildSingleResumeBackupExport } = await import('../../modules/backup');
    const exported = await buildSingleResumeBackupExport({
      resume: resume.value,
      sourceOverride: override.value,
      versions: versions.value,
    });
    await deps.download(exported.artifact);
    recordBackupTimestamp();
    return { ok: true, filename: exported.artifact.filename };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? `Backup failed: ${err.message}` : 'Backup failed.',
    };
  }
}
