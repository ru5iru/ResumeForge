import { useRef } from 'react';
import { Button, Dialog } from '../ui';

export interface ConflictResolutionDialogProps {
  readonly open: boolean;
  readonly resumeTitle: string;
  readonly busyAction?: 'reload' | 'duplicate' | null | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onReloadLatest: () => void;
  readonly onSaveAsDuplicate: () => void;
  readonly onClose: () => void;
}

export function ConflictResolutionDialog({
  open,
  resumeTitle,
  busyAction = null,
  errorMessage = null,
  onReloadLatest,
  onSaveAsDuplicate,
  onClose,
}: ConflictResolutionDialogProps) {
  const duplicateBtnRef = useRef<HTMLButtonElement>(null);
  const isBusy = busyAction !== null;

  const revisionSummary =
    'This tab was editing an older copy, but a newer copy of this resume is already saved on this device.';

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
      <div className="space-y-3 text-sm text-text-secondary">
        <p className="m-0 tabular-nums">{revisionSummary}</p>
        <ul className="m-0 list-disc space-y-2 pl-5">
          <li>
            <strong className="font-medium text-text">Save my edits as a copy</strong> creates a
            separate resume containing your unsaved changes while keeping the other tab&apos;s newer
            version intact.
          </li>
          <li>
            <strong className="font-medium text-text">Reload latest version</strong> loads the newer
            saved version and discards unsaved edits in this tab.
          </li>
        </ul>
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
          >
            {errorMessage}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
