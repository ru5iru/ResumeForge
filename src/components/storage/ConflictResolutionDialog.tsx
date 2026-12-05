import { useRef } from 'react';
import { Button, Dialog } from '../ui';

export interface ConflictResolutionDialogProps {
  readonly open: boolean;
  readonly resumeTitle: string;
  readonly localRevision: number;
  readonly currentRevision?: number | undefined;
  readonly busyAction?: 'reload' | 'duplicate' | null | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onReloadLatest: () => void;
  readonly onSaveAsDuplicate: () => void;
  readonly onClose: () => void;
}

export function ConflictResolutionDialog({
  open,
  resumeTitle,
  localRevision,
  currentRevision,
  busyAction = null,
  errorMessage = null,
  onReloadLatest,
  onSaveAsDuplicate,
  onClose,
}: ConflictResolutionDialogProps) {
  const duplicateBtnRef = useRef<HTMLButtonElement>(null);
  const isBusy = busyAction !== null;

  const revisionSummary =
    currentRevision !== undefined
      ? `This tab was editing revision ${localRevision}, but revision ${currentRevision} is already saved in local storage.`
      : `This tab was editing revision ${localRevision}, but a newer revision is already saved in local storage.`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Resume changed in another tab"
      description={`To prevent silent data loss, your changes to "${resumeTitle}" were paused.`}
      initialFocusRef={duplicateBtnRef}
      footer={
        <>
          <Button variant="secondary" disabled={isBusy} onClick={onReloadLatest}>
            {busyAction === 'reload' ? 'Reloading…' : 'Reload latest version'}
          </Button>
          <Button
            ref={duplicateBtnRef}
            variant="primary"
            disabled={isBusy}
            onClick={onSaveAsDuplicate}
          >
            {busyAction === 'duplicate' ? 'Saving copy…' : 'Save my edits as a copy'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-text">
        <p className="m-0">{revisionSummary}</p>
        <ul className="m-0 list-disc space-y-1 pl-5 text-text-muted">
          <li>
            <strong className="text-text">Save my edits as a copy</strong> creates a separate resume
            containing your unsaved changes while keeping the other tab&apos;s newer version intact.
          </li>
          <li>
            <strong className="text-text">Reload latest version</strong> loads the newer saved
            revision and discards unsaved edits in this tab.
          </li>
        </ul>
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-md border border-danger bg-surface-subtle px-3 py-2 text-sm text-danger"
          >
            {errorMessage}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
