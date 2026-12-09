import type { ResumeDocument } from '../../modules/core';
import type { EditorSaveStatus } from '../../modules/editor';
import type { StorageError, StorageQuotaEstimate } from '../../modules/storage';
import { ConflictResolutionDialog, StorageQuotaBanner } from '../storage';
import { Button } from '../ui';

const STATUS_LABELS: Readonly<Record<EditorSaveStatus, string>> = {
  idle: 'Ready',
  dirty: 'Unsaved edits',
  saving: 'Saving…',
  saved: 'Saved locally',
  error: 'Save failed',
};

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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            data-save-status={saveStatus}
            className="rounded-sm border border-border bg-surface-muted px-2 py-0.5 font-semibold text-text"
          >
            {STATUS_LABELS[saveStatus]}
          </span>
          <span className="text-text-muted">Revision {document.revision}</span>
          {lastSavedAt ? <span className="text-text-muted">Updated {lastSavedAt}</span> : null}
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
