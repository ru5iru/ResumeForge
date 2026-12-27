import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  buildFullBackupExport,
  buildRestorePreview,
  executeTransactionalRestore,
  MAX_FULL_BACKUP_VERSIONS,
  parseBackupJson,
  PLAINTEXT_BACKUP_WARNING,
  type BackupEnvelope,
  type RestoreMode,
  type RestorePreviewSummary,
} from '../../modules/backup';
import { triggerBrowserFileDownload } from '../../modules/export';
import {
  getStorageQuotaEstimate,
  loadLastBackupAt,
  recordBackupTimestamp,
  requestPersistentStorage,
  versionRepository,
  type StorageQuotaEstimate,
  type StoredArtifactRecord,
} from '../../modules/storage';
import { DB_SCHEMA_VERSION, getDefaultDatabase } from '../../modules/storage/db';
import { openAndMigrateDatabase } from '../../modules/storage/migrations';
import { formatBackupParseError, RestorePreviewDialog } from '../backup';
import { OfflineReadinessIndicator, useOfflineReadiness } from '../offline';
import { Button, Dialog } from '../ui';
import { StorageSettingsPanel } from './StorageSettingsPanel';

interface PendingRestorePayload {
  readonly envelope: BackupEnvelope;
  readonly decodedArtifacts: readonly StoredArtifactRecord[];
  readonly preview: RestorePreviewSummary;
}

export function SettingsWorkspace() {
  const { snapshot: offlineSnapshot, retrySetup } = useOfflineReadiness();
  const [quotaEstimate, setQuotaEstimate] = useState<StorageQuotaEstimate | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [persistApiSupported, setPersistApiSupported] = useState<boolean>(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => loadLastBackupAt());
  const [busy, setBusy] = useState(false);
  const [storageStatus, setStorageStatus] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupOmissions, setBackupOmissions] = useState<readonly string[]>([]);
  const [totalVersionCount, setTotalVersionCount] = useState<number>(0);
  const [resumeVersionRows, setResumeVersionRows] = useState<
    ReadonlyArray<{ readonly id: string; readonly title: string; readonly versionCount: number }>
  >([]);
  const [cleanupTarget, setCleanupTarget] = useState<{
    readonly id: string;
    readonly title: string;
    readonly versionCount: number;
  } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestorePayload | null>(null);

  const refreshStorageInfo = useCallback(async () => {
    const estimate = await getStorageQuotaEstimate();
    setQuotaEstimate(estimate);
    try {
      const db = getDefaultDatabase();
      const openRes = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION);
      if (openRes.ok) {
        const [allResumes, allVersions] = await Promise.all([
          db.resumes.toArray(),
          db.versions.toArray(),
        ]);
        setTotalVersionCount(allVersions.length);
        const counts = new Map<string, number>();
        for (const v of allVersions) {
          counts.set(v.resumeId, (counts.get(v.resumeId) ?? 0) + 1);
        }
        setResumeVersionRows(
          allResumes.map((r) => ({
            id: r.id,
            title: r.title,
            versionCount: counts.get(r.id) ?? 0,
          })),
        );
      }
    } catch {
      // Non-fatal
    }

    const storageApi = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    const supported = Boolean(storageApi && typeof storageApi.persist === 'function');
    setPersistApiSupported(supported);
    if (storageApi && typeof storageApi.persisted === 'function') {
      try {
        const isPersisted = await storageApi.persisted();
        setPersisted(isPersisted);
      } catch {
        setPersisted(null);
      }
    } else {
      setPersisted(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const storageApi = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    const supported = Boolean(storageApi && typeof storageApi.persist === 'function');

    void getStorageQuotaEstimate().then(async (estimate) => {
      if (!active) return;
      setQuotaEstimate(estimate);
      try {
        const db = getDefaultDatabase();
        const openRes = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION);
        if (openRes.ok && active) {
          const [allResumes, allVersions] = await Promise.all([
            db.resumes.toArray(),
            db.versions.toArray(),
          ]);
          if (active) {
            setTotalVersionCount(allVersions.length);
            const counts = new Map<string, number>();
            for (const v of allVersions) {
              counts.set(v.resumeId, (counts.get(v.resumeId) ?? 0) + 1);
            }
            setResumeVersionRows(
              allResumes.map((r) => ({
                id: r.id,
                title: r.title,
                versionCount: counts.get(r.id) ?? 0,
              })),
            );
          }
        }
      } catch {
        // Non-fatal
      }
      setPersistApiSupported(supported);
      if (storageApi && typeof storageApi.persisted === 'function') {
        try {
          const isPersisted = await storageApi.persisted();
          if (active) setPersisted(isPersisted);
        } catch {
          if (active) setPersisted(null);
        }
      } else {
        setPersisted(null);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  async function handleExportFullBackup() {
    if (busy) return;
    setBusy(true);
    setBackupError(null);
    setBackupStatus(null);
    setBackupOmissions([]);

    try {
      const db = getDefaultDatabase();
      const openResult = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION);
      if (!openResult.ok) {
        setBackupError(openResult.message);
        return;
      }

      const [resumes, sourceOverrides, versions, artifacts, preferences] = await Promise.all([
        db.resumes.toArray(),
        db.sourceOverrides.toArray(),
        db.versions.toArray(),
        db.artifacts.toArray(),
        db.preferences.toArray(),
      ]);

      const outcome = await buildFullBackupExport({
        resumes,
        sourceOverrides,
        versions,
        artifacts,
        preferences,
        includeArtifacts: true,
      });

      if (!outcome.ok) {
        setBackupError(outcome.message);
        return;
      }

      triggerBrowserFileDownload(outcome.artifact);
      setLastBackupAt(recordBackupTimestamp());
      setBackupOmissions(outcome.omissionReasons);
      const omissionNote =
        outcome.omissionReasons.length > 0
          ? ` (${outcome.omissionReasons.length} omission note(s) below)`
          : '';
      setBackupStatus(
        `Exported full local backup: ${outcome.artifact.filename} (${resumes.length} resume(s))${omissionNote}.`,
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Unable to export backup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBackupFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;

    setBusy(true);
    setBackupError(null);
    setBackupStatus(null);
    setBackupOmissions([]);
    setPendingRestore(null);

    try {
      const text = await file.text();
      const parsed = await parseBackupJson(text);
      if (!parsed.ok) {
        setBackupError(formatBackupParseError(parsed.code));
        return;
      }

      const db = getDefaultDatabase();
      const openResult = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION);
      if (!openResult.ok) {
        setBackupError(openResult.message);
        return;
      }

      const existingResumes = await db.resumes.toArray();
      const preview = buildRestorePreview(parsed.envelope, existingResumes);
      setPendingRestore({
        envelope: parsed.envelope,
        decodedArtifacts: parsed.decodedArtifacts,
        preview,
      });
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Unable to read backup file.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRestore(mode: RestoreMode) {
    if (!pendingRestore || busy) return;
    setBusy(true);
    setBackupError(null);
    setBackupStatus(null);
    setBackupOmissions([]);

    try {
      if (mode === 'merge-overwrite-conflicts' && pendingRestore.preview.conflicts.length > 0) {
        for (const conflict of pendingRestore.preview.conflicts) {
          await versionRepository.createSnapshot({
            resumeId: conflict.resumeId,
            sourceMode: 'generated',
            label: 'Before backup restore',
          });
        }
      }

      const result = await executeTransactionalRestore({
        envelope: pendingRestore.envelope,
        decodedArtifacts: pendingRestore.decodedArtifacts,
        mode,
        explicitConfirmation: true,
      });

      if (!result.ok) {
        setBackupError(result.message);
        return;
      }

      setPendingRestore(null);
      setBackupStatus(
        `Restore complete: ${result.applied.resumesWritten} resume(s) written, ${result.applied.resumesSkipped} skipped, ${result.applied.overridesWritten} override(s), ${result.applied.versionsWritten} snapshot(s).`,
      );
      await refreshStorageInfo();
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestPersist() {
    if (busy) return;
    setBusy(true);
    setStorageStatus(null);
    try {
      const granted = await requestPersistentStorage();
      setPersisted(granted);
      setStorageStatus(
        granted
          ? 'Persistent local storage granted by browser.'
          : 'Browser did not grant persistent storage (data remains in best-effort browser storage).',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmCleanupVersions() {
    if (!cleanupTarget || busy) return;
    setBusy(true);
    setStorageStatus(null);
    try {
      const db = getDefaultDatabase();
      const openRes = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION);
      if (!openRes.ok) {
        setStorageStatus(`Unable to open local storage: ${openRes.message}`);
        return;
      }
      const versions = await db.versions.where('resumeId').equals(cleanupTarget.id).toArray();
      const newestFirst = [...versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const toDelete = newestFirst.slice(1).map((v) => v.id);
      if (toDelete.length > 0) {
        await db.versions.bulkDelete(toDelete);
      }
      setStorageStatus(
        `Cleaned up ${toDelete.length} older version(s) for "${cleanupTarget.title}" (kept the latest restore point).`,
      );
      setCleanupTarget(null);
      await refreshStorageInfo();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAllLocalData() {
    if (busy) return;
    setBusy(true);
    setStorageStatus(null);
    setBackupError(null);
    try {
      const db = getDefaultDatabase();
      const openResult = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION);
      if (!openResult.ok) {
        setStorageStatus(`Unable to open local storage: ${openResult.message}`);
        return;
      }
      await db.transaction(
        'rw',
        [db.resumes, db.sourceOverrides, db.versions, db.artifacts, db.drafts, db.preferences],
        async () => {
          await Promise.all([
            db.resumes.clear(),
            db.sourceOverrides.clear(),
            db.versions.clear(),
            db.artifacts.clear(),
            db.drafts.clear(),
            db.preferences.clear(),
          ]);
        },
      );
      setPendingRestore(null);
      setStorageStatus('All local ResumeForge data in this browser has been permanently erased.');
      await refreshStorageInfo();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-slot="settings-workspace" className="mt-6 flex flex-col gap-6">
      <OfflineReadinessIndicator snapshot={offlineSnapshot} onRetrySetup={retrySetup} />

      <section
        aria-labelledby="backup-restore-heading"
        data-slot="backup-restore-section"
        className="flex flex-col gap-4 rounded-md border border-border bg-surface p-6 shadow-sm"
      >
        <div>
          <h2 id="backup-restore-heading" className="mt-0 mb-1 text-base font-medium text-text">
            Local backup and restore
          </h2>
          <p className="m-0 text-sm text-text-secondary">
            Export all resumes, custom LaTeX overrides, saved versions, and preferences as a
            versioned JSON file, or restore a previous backup locally.
          </p>
        </div>

        <p
          role="note"
          data-slot="settings-plaintext-warning"
          className="m-0 rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
        >
          {PLAINTEXT_BACKUP_WARNING}
        </p>

        {totalVersionCount > MAX_FULL_BACKUP_VERSIONS ? (
          <p
            role="note"
            data-slot="backup-cap-notice"
            className="m-0 rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
          >
            This workspace has {totalVersionCount.toLocaleString()} saved version snapshots. Full
            backup includes up to {MAX_FULL_BACKUP_VERSIONS.toLocaleString()} newest versions (10
            MiB cap) and will list any omitted history. Export individual resumes from the Dashboard
            to keep full per-resume history.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => void handleExportFullBackup()}
          >
            Export full backup (JSON)
          </Button>

          <label className="rf-interactive inline-flex h-8 cursor-pointer items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text shadow-sm hover:bg-hover-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring">
            <span>Import backup (.json)</span>
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              aria-label="Import backup JSON file"
              className="sr-only"
              onChange={(event) => void handleBackupFileSelected(event)}
            />
          </label>
        </div>

        {backupError ? (
          <p
            role="alert"
            className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-4 py-3 text-xs text-danger"
          >
            {backupError}
          </p>
        ) : null}

        {backupStatus ? (
          <p
            role="status"
            className="m-0 rounded-sm border border-border bg-surface-muted px-4 py-3 text-xs font-medium text-success"
          >
            {backupStatus}
          </p>
        ) : null}

        {backupOmissions.length > 0 ? (
          <ul
            data-slot="backup-omissions-list"
            className="m-0 list-disc rounded-sm border border-warning/40 bg-warning-bg py-2 pr-4 pl-6 text-xs text-text"
          >
            {backupOmissions.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}

        {pendingRestore ? (
          <RestorePreviewDialog
            preview={pendingRestore.preview}
            exportingBackup={busy}
            onExportCurrentBackup={handleExportFullBackup}
            onConfirm={(mode) => void handleConfirmRestore(mode)}
            onCancel={() => {
              setPendingRestore(null);
              setBackupError(null);
            }}
          />
        ) : null}
      </section>

      <section
        aria-labelledby="storage-versions-heading"
        data-slot="storage-version-breakdown"
        className="flex flex-col gap-3 rounded-md border border-border bg-surface p-6 shadow-sm"
      >
        <div>
          <h2 id="storage-versions-heading" className="mt-0 mb-1 text-base font-medium text-text">
            Per-resume version history
          </h2>
          <p className="m-0 text-xs text-text-secondary">
            Total saved restore points: {totalVersionCount}. Cleaning up old versions keeps the most
            recent restore point and always asks confirmation first.
          </p>
        </div>

        {resumeVersionRows.length === 0 ? (
          <p className="m-0 text-xs text-text-muted">No saved resumes in local storage yet.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {resumeVersionRows.map((row) => (
              <li
                key={row.id}
                data-slot="storage-resume-version-row"
                className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted/40 px-3 py-2 text-xs"
              >
                <div className="min-w-[10rem] flex-1 break-words [overflow-wrap:anywhere]">
                  <strong className="font-medium text-text">{row.title}</strong>
                  <span className="ml-2 whitespace-nowrap text-text-secondary">
                    {row.versionCount} {row.versionCount === 1 ? 'version' : 'versions'}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy || row.versionCount <= 1}
                  aria-label={`Clean up old versions for ${row.title}`}
                  onClick={() => setCleanupTarget(row)}
                >
                  Clean up old versions
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={cleanupTarget !== null}
        title="Clean up old version history?"
        {...(cleanupTarget
          ? {
              description: `This will permanently delete ${Math.max(0, cleanupTarget.versionCount - 1)} older snapshot(s) for "${cleanupTarget.title}" and keep only the newest restore point.`,
            }
          : {})}
        onClose={() => setCleanupTarget(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => setCleanupTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => void handleConfirmCleanupVersions()}
            >
              Confirm clean-up
            </Button>
          </div>
        }
      >
        <p className="m-0 text-xs text-text-secondary">
          Your current resume content is not modified. Only older version snapshots are removed.
        </p>
      </Dialog>

      <StorageSettingsPanel
        quotaEstimate={quotaEstimate}
        persisted={persisted}
        persistApiSupported={persistApiSupported}
        lastBackupAt={lastBackupAt}
        busy={busy}
        statusMessage={storageStatus}
        onRefreshEstimate={() => void refreshStorageInfo()}
        onRequestPersist={() => void handleRequestPersist()}
        onDeleteAllLocalData={() => void handleDeleteAllLocalData()}
      />
    </div>
  );
}
