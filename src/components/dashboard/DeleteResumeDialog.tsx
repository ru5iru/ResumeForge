import { useRef } from 'react';
import type { ResumeDocument } from '../../modules/core';
import { Button, Dialog } from '../ui';

export interface DeleteResumeDialogProps {
  readonly resume: ResumeDocument | null;
  readonly deleting?: boolean | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onCancel: () => void;
  readonly onConfirm: (resume: ResumeDocument) => void;
}

export function DeleteResumeDialog({
  resume,
  deleting = false,
  errorMessage = null,
  onCancel,
  onConfirm,
}: DeleteResumeDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={resume !== null}
      onClose={deleting ? () => undefined : onCancel}
      title="Delete resume?"
      description={
        resume
          ? `Permanently delete "${resume.title}" and all of its local versions, drafts, and compiled artifacts.`
          : 'Permanently delete this resume from local storage.'
      }
      initialFocusRef={cancelBtnRef}
      footer={
        <>
          <Button ref={cancelBtnRef} variant="secondary" disabled={deleting} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleting}
            disabled={resume === null || deleting}
            onClick={() => {
              if (resume) {
                onConfirm(resume);
              }
            }}
          >
            Delete resume
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-text-secondary">
        <p className="m-0">
          This action removes only{' '}
          <strong className="font-medium text-text">{resume ? resume.title : 'this resume'}</strong>{' '}
          from local IndexedDB storage and cannot be undone. Other saved resumes are not affected.
        </p>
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
