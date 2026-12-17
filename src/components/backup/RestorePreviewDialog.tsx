import { useEffect, useRef, useState } from 'react';
import {
  canExecuteRestore,
  type RestoreMode,
  type RestorePreviewSummary,
} from '../../modules/backup';
import { formatLocalTimestamp } from '../../modules/core';
import { Button } from '../ui';
import { describeRestoreModeImpact, formatBackupScopeLabel } from './backupWording';

export interface RestorePreviewDialogProps {
  readonly preview: RestorePreviewSummary;
  readonly initialMode?: RestoreMode;
  readonly exportingBackup?: boolean;
  readonly onExportCurrentBackup?: () => Promise<void> | void;
  readonly onConfirm: (mode: RestoreMode) => void;
  readonly onCancel: () => void;
}

export function RestorePreviewDialog({
  preview,
  initialMode,
  exportingBackup = false,
  onExportCurrentBackup,
  onConfirm,
  onCancel,
}: RestorePreviewDialogProps) {
  const [selectedMode, setSelectedMode] = useState<RestoreMode>(
    initialMode ?? preview.recommendedMode,
  );
  const [explicitConfirmation, setExplicitConfirmation] = useState(false);
  const previewRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previewRef.current?.focus();
  }, []);

  const confirmEnabled = canExecuteRestore(preview, selectedMode, explicitConfirmation);
  const modeImpactSummary = describeRestoreModeImpact(preview, selectedMode);

  return (
    <section
      ref={previewRef}
      tabIndex={-1}
      role="region"
      aria-label="Backup restore preview"
      data-slot="restore-preview"
      data-conflict-count={preview.counts.conflictingResumes}
      className="flex flex-col gap-5 rounded-md border border-border bg-surface p-6 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      <header className="border-b border-border pb-4">
        <h2 className="m-0 text-lg font-medium text-text">Restore backup preview</h2>
        <p className="rf-folio mt-1 mb-0">
          {formatBackupScopeLabel(preview.scope)} · Exported{' '}
          {formatLocalTimestamp(preview.exportedAt)}
        </p>
      </header>

      <p
        role="note"
        data-slot="restore-plaintext-warning"
        className="m-0 rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
      >
        {preview.plaintextWarning}
      </p>

      <dl
        data-slot="restore-counts"
        className="m-0 grid grid-cols-2 gap-3 rounded-sm border border-border bg-surface-muted/60 p-4 text-xs sm:grid-cols-3 lg:grid-cols-4"
      >
        <div>
          <dt className="text-text-muted">Resumes in backup</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.resumes}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">New resumes</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.newResumes}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Conflicts with local resumes</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.conflictingResumes}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Custom LaTeX overrides</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.sourceOverrides}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Saved versions</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.versions}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Saved PDF files</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.artifacts} (omitted: {preview.counts.omittedArtifacts})
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Preferences</dt>
          <dd className="rf-folio mt-1 ml-0 text-sm font-medium text-text">
            {preview.counts.preferences}
          </dd>
        </div>
      </dl>

      {preview.conflicts.length > 0 ? (
        <div
          data-slot="restore-conflicts"
          className="rounded-sm border border-warning/40 bg-warning-bg/60 p-4 text-xs"
        >
          <h3 className="mt-0 mb-2 text-sm font-medium text-warning">
            Conflicting resumes ({preview.conflicts.length})
          </h3>
          <ul className="m-0 list-disc space-y-1 pl-4 text-text-secondary tabular-nums">
            {preview.conflicts.map((conflict) => (
              <li key={conflict.resumeId}>
                <strong className="font-medium text-text">{conflict.incomingTitle}</strong> (in this
                backup) conflicts with the copy already on this device,{' '}
                <strong className="font-medium text-text">{conflict.existingTitle}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-sm font-medium text-text">Restore mode</legend>
        <label className="flex cursor-pointer items-start gap-2 rounded-sm border border-border bg-surface-muted/40 p-3 text-xs text-text">
          <input
            type="radio"
            name="restore-mode"
            value="merge-keep-existing"
            checked={selectedMode === 'merge-keep-existing'}
            onChange={() => setSelectedMode('merge-keep-existing')}
            className="mt-0.5 accent-accent"
          />
          <span>Merge — add new resumes and keep existing local copies on conflict</span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 rounded-sm border border-border bg-surface-muted/40 p-3 text-xs text-text">
          <input
            type="radio"
            name="restore-mode"
            value="merge-overwrite-conflicts"
            checked={selectedMode === 'merge-overwrite-conflicts'}
            onChange={() => setSelectedMode('merge-overwrite-conflicts')}
            className="mt-0.5 accent-accent"
          />
          <span>
            Merge — overwrite conflicting local resumes, including their custom LaTeX, with backup
            copies
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 rounded-sm border border-danger/30 bg-danger-bg/40 p-3 text-xs text-text">
          <input
            type="radio"
            name="restore-mode"
            value="replace-all"
            checked={selectedMode === 'replace-all'}
            onChange={() => setSelectedMode('replace-all')}
            className="mt-0.5 accent-danger"
          />
          <span>
            Replace all — erase current local data ({preview.existingResumeCount} resume(s)) and
            restore only this backup
          </span>
        </label>
      </fieldset>

      <div
        role="note"
        data-slot="restore-mode-impact"
        className="flex flex-col gap-2 rounded-sm border border-border bg-surface-muted/60 px-4 py-3 text-xs text-text"
      >
        <p className="m-0 font-medium">{modeImpactSummary}</p>
        {selectedMode === 'replace-all' &&
        preview.existingResumeCount > 0 &&
        onExportCurrentBackup ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-text-secondary">
              Save a copy of your current resumes before erasing them:
            </span>
            <Button
              variant="secondary"
              size="sm"
              loading={exportingBackup}
              onClick={() => void onExportCurrentBackup()}
            >
              Download safety backup first
            </Button>
          </div>
        ) : null}
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
        <input
          type="checkbox"
          checked={explicitConfirmation}
          onChange={(event) => setExplicitConfirmation(event.target.checked)}
          className="h-4 w-4 accent-accent"
        />
        <span>I confirm that I want to apply this restore mode to my local ResumeForge data.</span>
      </label>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={!confirmEnabled}
          onClick={() => {
            if (confirmEnabled) {
              onConfirm(selectedMode);
            }
          }}
        >
          Confirm restore
        </Button>
      </div>
    </section>
  );
}
