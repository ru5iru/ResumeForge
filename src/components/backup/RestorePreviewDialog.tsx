import { useState } from 'react';
import {
  canExecuteRestore,
  type RestoreMode,
  type RestorePreviewSummary,
} from '../../modules/backup';

export interface RestorePreviewDialogProps {
  readonly preview: RestorePreviewSummary;
  readonly initialMode?: RestoreMode;
  readonly onConfirm: (mode: RestoreMode) => void;
  readonly onCancel: () => void;
}

export function RestorePreviewDialog({
  preview,
  initialMode,
  onConfirm,
  onCancel,
}: RestorePreviewDialogProps) {
  const [selectedMode, setSelectedMode] = useState<RestoreMode>(
    initialMode ?? preview.recommendedMode,
  );
  const [explicitConfirmation, setExplicitConfirmation] = useState(false);

  const confirmEnabled = canExecuteRestore(preview, selectedMode, explicitConfirmation);

  return (
    <section
      className="rf-restore-preview"
      role="region"
      aria-label="Backup restore preview"
      data-slot="restore-preview"
      data-conflict-count={preview.counts.conflictingResumes}
    >
      <header className="rf-restore-preview-header">
        <h2>Restore backup preview</h2>
        <p className="rf-restore-preview-meta">
          Scope: {preview.scope} · Exported: {preview.exportedAt}
        </p>
      </header>

      <p className="rf-restore-warning" role="note" data-slot="restore-plaintext-warning">
        {preview.plaintextWarning}
      </p>

      <dl className="rf-restore-counts" data-slot="restore-counts">
        <div>
          <dt>Resumes in backup</dt>
          <dd>{preview.counts.resumes}</dd>
        </div>
        <div>
          <dt>New resumes</dt>
          <dd>{preview.counts.newResumes}</dd>
        </div>
        <div>
          <dt>Conflicts with local resumes</dt>
          <dd>{preview.counts.conflictingResumes}</dd>
        </div>
        <div>
          <dt>Custom LaTeX overrides</dt>
          <dd>{preview.counts.sourceOverrides}</dd>
        </div>
        <div>
          <dt>Version snapshots</dt>
          <dd>{preview.counts.versions}</dd>
        </div>
        <div>
          <dt>Embedded PDF artifacts</dt>
          <dd>
            {preview.counts.artifacts} (omitted: {preview.counts.omittedArtifacts})
          </dd>
        </div>
        <div>
          <dt>Preferences</dt>
          <dd>{preview.counts.preferences}</dd>
        </div>
      </dl>

      {preview.conflicts.length > 0 ? (
        <div className="rf-restore-conflicts" data-slot="restore-conflicts">
          <h3>Conflicting resumes ({preview.conflicts.length})</h3>
          <ul>
            {preview.conflicts.map((conflict) => (
              <li key={conflict.resumeId}>
                <strong>{conflict.incomingTitle}</strong> (backup rev {conflict.incomingRevision})
                conflicts with local <strong>{conflict.existingTitle}</strong> (local rev{' '}
                {conflict.existingRevision})
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <fieldset className="rf-restore-mode-fieldset">
        <legend>Restore mode</legend>
        <label>
          <input
            type="radio"
            name="restore-mode"
            value="merge-keep-existing"
            checked={selectedMode === 'merge-keep-existing'}
            onChange={() => setSelectedMode('merge-keep-existing')}
          />
          Merge — add new resumes and keep existing local copies on conflict
        </label>
        <label>
          <input
            type="radio"
            name="restore-mode"
            value="merge-overwrite-conflicts"
            checked={selectedMode === 'merge-overwrite-conflicts'}
            onChange={() => setSelectedMode('merge-overwrite-conflicts')}
          />
          Merge — overwrite conflicting local resumes with backup copies
        </label>
        <label>
          <input
            type="radio"
            name="restore-mode"
            value="replace-all"
            checked={selectedMode === 'replace-all'}
            onChange={() => setSelectedMode('replace-all')}
          />
          Replace all — erase current local data ({preview.existingResumeCount} resume(s)) and
          restore only this backup
        </label>
      </fieldset>

      <label className="rf-restore-confirm-check">
        <input
          type="checkbox"
          checked={explicitConfirmation}
          onChange={(event) => setExplicitConfirmation(event.target.checked)}
        />
        I confirm that I want to apply this restore mode to my local ResumeForge data.
      </label>

      <div className="rf-restore-actions">
        <button type="button" className="rf-button rf-button-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="rf-button rf-button-primary"
          disabled={!confirmEnabled}
          onClick={() => {
            if (confirmEnabled) {
              onConfirm(selectedMode);
            }
          }}
        >
          Confirm restore
        </button>
      </div>
    </section>
  );
}
