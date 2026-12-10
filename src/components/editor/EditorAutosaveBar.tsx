import type { ResumeDocument } from '../../modules/core';
import type { EditorSaveStatus } from '../../modules/editor';
import type { StorageError, StorageQuotaEstimate } from '../../modules/storage';
import { ConflictResolutionDialog, StorageQuotaBanner } from '../storage';
import { Button, cn } from '../ui';

const STATUS_LABELS: Readonly<Record<EditorSaveStatus, string>> = {
  idle: 'Ready',
  dirty: 'Unsaved edits',
  saving: 'Saving…',
  saved: 'Saved locally',
  error: 'Save failed',
};

const STATUS_DOTS: Readonly<Record<EditorSaveStatus, string>> = {
  idle: 'bg-text-muted',
  dirty: 'bg-warning',
  saving: 'bg-info',
  saved: 'bg-success',
  error: 'bg-danger',
};

function formatTimestamp(iso: string): string {
  return iso.replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

export interface EditorAutosaveBarProps {
  readonly document: ResumeDocument;
  readonly saveStatus: EditorSaveStatus;
  readonly saveError: StorageError | null;
  readonly lastSavedAt: string | null;
  readonly quotaEstimate?: StorageQuotaEstimate | null;
  readonly conflictBusyAction?: 'reload' | 'duplicate' | null;
  readonly conflictErrorMessage?: string | null;
  readonly onRetrySave: () => void;
  readonly onExportDraft: () => void;
  readonly onReloadLatest: () => void;
  readonly onSaveAsDuplicate: () => void;
  readonly onDismissConflict: () => void;
}

export function EditorAutosaveBar({
  document,
  saveStatus,
  saveError,
  lastSavedAt,
  quotaEstimate = null,
  conflictBusyAction = null,
  conflictErrorMessage = null,
  onRetrySave,
  onExportDraft,
  onReloadLatest,
  onSaveAsDuplicate,
  onDismissConflict,
}: EditorAutosaveBarProps) {
  const isConflict = saveError?.kind === 'conflict';

  return (
    <div data-slot="editor-autosave-bar" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface px-4 py-3 text-xs shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span
            role="status"
            data-save-status={saveStatus}
            className="inline-flex items-center gap-2 font-medium text-text"
          >
            <span
              aria-hidden="true"
              className={cn('h-2 w-2 rounded-xs', STATUS_DOTS[saveStatus])}
            />
            {STATUS_LABELS[saveStatus]}
          </span>
          <span aria-hidden="true" className="text-border-strong">
            ·
          </span>
          <span className="rf-folio">Revision {document.revision}</span>
          {lastSavedAt ? (
            <>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span className="rf-folio">Updated {formatTimestamp(lastSavedAt)}</span>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {saveStatus === 'error' ? (
            <Button type="button" variant="secondary" size="sm" onClick={onRetrySave}>
              Retry save
            </Button>
          ) : null}
          <Button type="button" variant="secondary" size="sm" onClick={onExportDraft}>
            Export latest draft (JSON)
          </Button>
        </div>
      </div>

      <StorageQuotaBanner
        error={saveError}
        quotaEstimate={quotaEstimate}
        retrying={saveStatus === 'saving'}
        onExportBackup={onExportDraft}
        onRetrySave={onRetrySave}
      />

      <ConflictResolutionDialog
        open={isConflict}
        resumeTitle={document.title}
        localRevision={document.revision}
        currentRevision={saveError?.kind === 'conflict' ? saveError.currentRevision : undefined}
        busyAction={conflictBusyAction}
        errorMessage={conflictErrorMessage}
        onReloadLatest={onReloadLatest}
        onSaveAsDuplicate={onSaveAsDuplicate}
        onClose={onDismissConflict}
      />
    </div>
  );
}
