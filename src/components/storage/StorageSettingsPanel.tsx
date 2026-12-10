import { useState } from 'react';
import type { StorageQuotaEstimate } from '../../modules/storage';
import {
  canDeleteAllLocalData,
  DELETE_ALL_CONFIRMATION_PHRASE,
  describePersistenceState,
  describeQuotaEstimate,
} from './storageSettingsModel';

export interface StorageSettingsPanelProps {
  readonly quotaEstimate: StorageQuotaEstimate | null;
  readonly persisted: boolean | null;
  readonly persistApiSupported: boolean;
  readonly busy?: boolean;
  readonly statusMessage?: string | null;
  readonly onRefreshEstimate: () => void;
  readonly onRequestPersist: () => void;
  readonly onDeleteAllLocalData: () => void;
}

export function StorageSettingsPanel({
  quotaEstimate,
  persisted,
  persistApiSupported,
  busy = false,
  statusMessage = null,
  onRefreshEstimate,
  onRequestPersist,
  onDeleteAllLocalData,
}: StorageSettingsPanelProps) {
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);

  const deleteAllowed = !busy && canDeleteAllLocalData(confirmPhrase, confirmChecked);
  const canRequestPersist = !busy && persistApiSupported && persisted !== true;

  return (
    <section
      className="rf-storage-settings"
      aria-label="Local storage settings"
      data-slot="storage-settings-panel"
    >
      <div className="rf-storage-card" data-slot="storage-usage-section">
        <h3>Storage usage</h3>
        <p data-slot="storage-usage-summary">{describeQuotaEstimate(quotaEstimate)}</p>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={busy}
          onClick={onRefreshEstimate}
        >
          Refresh usage estimate
        </button>
      </div>

      <div className="rf-storage-card" data-slot="storage-persistence-section">
        <h3>Persistent storage</h3>
        <p data-slot="storage-persistence-summary">
          {describePersistenceState(persisted, persistApiSupported)}
        </p>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={!canRequestPersist}
          onClick={onRequestPersist}
        >
          Request persistent storage
        </button>
      </div>

      {statusMessage ? (
        <p className="rf-storage-status" role="status" data-slot="storage-settings-status">
          {statusMessage}
        </p>
      ) : null}

      <div className="rf-storage-card rf-storage-danger" data-slot="storage-delete-section">
        <h3>Delete all local data</h3>
        <p>
          Permanently erases all local resumes, custom LaTeX overrides, version snapshots, compiled
          PDFs, drafts, and preferences from this browser. Export a backup first if needed.
        </p>
        <label className="rf-storage-delete-input">
          Type <strong>{DELETE_ALL_CONFIRMATION_PHRASE}</strong> to confirm:
          <input
            type="text"
            value={confirmPhrase}
            placeholder={DELETE_ALL_CONFIRMATION_PHRASE}
            aria-label="Type DELETE ALL to confirm deleting all local data"
            onChange={(event) => setConfirmPhrase(event.target.value)}
          />
        </label>
        <label className="rf-storage-delete-check">
          <input
            type="checkbox"
            checked={confirmChecked}
            onChange={(event) => setConfirmChecked(event.target.checked)}
          />
          I understand all local ResumeForge data in this browser will be permanently erased.
        </label>
        <button
          type="button"
          className="rf-button rf-button-danger"
          disabled={!deleteAllowed}
          onClick={() => {
            if (deleteAllowed) {
              onDeleteAllLocalData();
            }
          }}
        >
          Delete all local data
        </button>
      </div>
    </section>
  );
}
