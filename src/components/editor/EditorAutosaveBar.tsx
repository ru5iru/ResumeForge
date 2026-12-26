import type { ReactNode } from 'react';
import { formatLocalTimestamp, type ResumeDocument } from '../../modules/core';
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
  return formatLocalTimestamp(iso);
}

export interface EditorAutosaveBarProps {
  readonly document: ResumeDocument;
  readonly headerSlot?: ReactNode;
  readonly actionsSlot?: ReactNode;
  /** Slim Getting started strip shown inline in the same card (RF-303). */
  readonly checklistSlot?: ReactNode;
  readonly saveStatus: EditorSaveStatus;
  readonly saveError: StorageError | null;
  readonly lastSavedAt: string | null;
  readonly quotaEstimate?: StorageQuotaEstimate | null;
  readonly conflictBusyAction?: 'reload' | 'duplicate' | null;
  readonly conflictErrorMessage?: string | null;
  readonly savingNewCopy?: boolean;
  readonly onRetrySave: () => void;
  readonly onExportDraft: () => void;
  readonly onReloadLatest: () => void;
  readonly onSaveAsDuplicate: () => void;
  readonly onSaveAsNewCopy?: () => void;
  readonly onDismissConflict: () => void;
  /** Set while some typed input cannot be saved (RF-245). */
  readonly unsavedInputMessage?: string | null;
}

export function EditorAutosaveBar({
  document,
  headerSlot,
  actionsSlot,
  checklistSlot,
  saveStatus,
  saveError,
  lastSavedAt,
  quotaEstimate = null,
  conflictBusyAction = null,
  conflictErrorMessage = null,
  savingNewCopy = false,
  onRetrySave,
  onExportDraft,
  onReloadLatest,
  onSaveAsDuplicate,
  onSaveAsNewCopy,
  onDismissConflict,
  unsavedInputMessage = null,
}: EditorAutosaveBarProps) {
  const isConflict = saveError?.kind === 'conflict';
  const isDeletedElsewhere = saveError?.kind === 'not_found';
  const blocked = unsavedInputMessage !== null && saveStatus !== 'error';
  const shownStatus = blocked ? 'dirty' : saveStatus;

  return (
    <div data-slot="editor-autosave-bar" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs shadow-sm sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {headerSlot}
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-save-status={shownStatus}
            title={lastSavedAt ? `Updated ${formatTimestamp(lastSavedAt)}` : undefined}
            className="inline-flex shrink-0 items-center gap-1.5 font-medium text-text"
          >
            <span
              aria-hidden="true"
              className={cn('h-2 w-2 rounded-xs', STATUS_DOTS[shownStatus])}
            />
            {STATUS_LABELS[shownStatus]}
          </span>
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-slot="autosave-live-announcer"
            className="sr-only"
          >
            {shownStatus === 'saved'
              ? 'Changes saved locally.'
              : saveStatus === 'error'
                ? `Save failed. ${saveError?.message ?? ''}`.trim()
                : ''}
          </span>
          {lastSavedAt ? (
            // Below 1800 px the timestamp moves into the status tooltip so the header stays on one row.
            <span data-slot="autosave-updated" className="rf-folio hidden min-[1800px]:inline">
              Updated {formatTimestamp(lastSavedAt)}
            </span>
          ) : null}
        </div>

        {checklistSlot ? (
          // From 640 px to 1365 px the checklist gets its own row so Rename and Export stay beside the title.
          <div className="min-w-0 sm:order-last sm:basis-full min-[1366px]:contents">
            {checklistSlot}
          </div>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {saveStatus === 'error' ? (
            <>
              <Button type="button" variant="secondary" size="sm" onClick={onRetrySave}>
                Retry save
              </Button>
              {/* Rescue path: stays one click away while saving fails. */}
              <Button type="button" variant="secondary" size="sm" onClick={onExportDraft}>
                Export latest draft (JSON)
              </Button>
            </>
          ) : null}
          {actionsSlot}
        </div>
      </div>

      {isDeletedElsewhere ? (
        <div
          role="alert"
          data-slot="deleted-elsewhere-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger-bg px-4 py-3 text-xs text-text"
        >
          <p className="m-0">
            <strong className="font-medium text-danger">
              This resume was deleted in another tab or window.
            </strong>{' '}
            Your typed edits are still on this screen — save them as a new copy so nothing is lost.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {onSaveAsNewCopy ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={savingNewCopy}
                onClick={onSaveAsNewCopy}
              >
                Save as new copy
              </Button>
            ) : null}
            <Button type="button" variant="secondary" size="sm" onClick={onExportDraft}>
              Export draft (JSON)
            </Button>
          </div>
        </div>
      ) : null}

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
        busyAction={conflictBusyAction}
        errorMessage={conflictErrorMessage}
        onReloadLatest={onReloadLatest}
        onSaveAsDuplicate={onSaveAsDuplicate}
        onClose={onDismissConflict}
      />
    </div>
  );
}
