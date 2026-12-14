import { useState } from 'react';
import { formatLocalTimestamp } from '../../modules/core';
import type { StorageQuotaEstimate } from '../../modules/storage';
import { Button, Input } from '../ui';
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
  readonly lastBackupAt?: string | null;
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
  lastBackupAt = null,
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
      aria-label="Local storage settings"
      data-slot="storage-settings-panel"
      className="flex flex-col gap-4"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div
          data-slot="storage-usage-section"
          className="flex flex-col justify-between gap-4 rounded-md border border-border bg-surface p-5 shadow-sm"
        >
          <div>
            <h3 className="mt-0 mb-1 text-base font-medium text-text">Storage usage</h3>
            <p
              data-slot="storage-usage-summary"
              className="m-0 text-sm text-text-secondary tabular-nums"
            >
              {describeQuotaEstimate(quotaEstimate)}
            </p>
            <p data-slot="settings-last-backup" className="mt-2 mb-0 text-xs text-text-secondary">
              Last backup: {lastBackupAt ? formatLocalTimestamp(lastBackupAt) : 'Never backed up'}
            </p>
          </div>
          <div>
            <Button variant="secondary" size="sm" disabled={busy} onClick={onRefreshEstimate}>
              Refresh usage estimate
            </Button>
          </div>
        </div>

        <div
          data-slot="storage-persistence-section"
          className="flex flex-col justify-between gap-4 rounded-md border border-border bg-surface p-5 shadow-sm"
        >
          <div>
            <h3 className="mt-0 mb-1 text-base font-medium text-text">Persistent storage</h3>
            <p data-slot="storage-persistence-summary" className="m-0 text-sm text-text-secondary">
              {describePersistenceState(persisted, persistApiSupported)}
            </p>
          </div>
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={!canRequestPersist}
              onClick={onRequestPersist}
            >
              Request persistent storage
            </Button>
          </div>
        </div>
      </div>

      {statusMessage ? (
        <p
          role="status"
          data-slot="storage-settings-status"
          className="m-0 rounded-sm border border-border bg-surface-muted px-4 py-3 text-xs font-medium text-success"
        >
          {statusMessage}
        </p>
      ) : null}

      <div
        data-slot="storage-delete-section"
        className="flex flex-col gap-4 rounded-md border border-danger/40 bg-danger-bg/60 p-5"
      >
        <div>
          <h3 className="mt-0 mb-1 text-base font-medium text-danger">Delete all local data</h3>
          <p className="m-0 text-sm text-text-secondary">
            Permanently erases all local resumes, custom LaTeX overrides, version snapshots,
            compiled PDFs, drafts, and preferences from this browser. Export a backup first if
            needed.
          </p>
        </div>

        <label className="flex max-w-sm flex-col gap-2 text-xs text-text">
          <span>
            Type <strong className="font-mono font-medium">{DELETE_ALL_CONFIRMATION_PHRASE}</strong>{' '}
            to confirm:
          </span>
          <Input
            type="text"
            value={confirmPhrase}
            placeholder={DELETE_ALL_CONFIRMATION_PHRASE}
            aria-label="Type DELETE ALL to confirm deleting all local data"
            onChange={(event) => setConfirmPhrase(event.target.value)}
          />
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
          <input
            type="checkbox"
            checked={confirmChecked}
            onChange={(event) => setConfirmChecked(event.target.checked)}
            className="h-4 w-4 accent-danger"
          />
          <span>
            I understand all local ResumeForge data in this browser will be permanently erased.
          </span>
        </label>

        <div>
          <Button
            variant="danger"
            size="sm"
            disabled={!deleteAllowed}
            onClick={() => {
              if (deleteAllowed) {
                onDeleteAllLocalData();
              }
            }}
          >
            Delete all local data
          </Button>
        </div>
      </div>
    </section>
  );
}
