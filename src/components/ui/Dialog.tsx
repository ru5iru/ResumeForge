import { useEffect, useId, useRef } from 'react';
import type { MouseEvent, ReactNode, RefObject } from 'react';
import { Button } from './Button';
import { cn } from './cn';
import { CloseIcon } from './Icons';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  initialFocusRef,
  className,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const idBase = useId();
  const titleId = `rf-dialog-title-${idBase}`;
  const descriptionId = description ? `rf-dialog-desc-${idBase}` : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.showModal();
        const target = initialFocusRef?.current ?? dialog;
        target.focus();
      }
    } else if (dialog.open) {
      dialog.close();
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    }
  }, [open, initialFocusRef]);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className={cn(
        'm-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-border bg-surface p-0 text-text shadow-md',
        'backdrop:bg-black/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
        <div>
          <h2 id={titleId} className="m-0 text-base font-medium text-text">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="mt-1 mb-0 text-sm text-text-secondary">
              {description}
            </p>
          ) : null}
        </div>
        <Button variant="ghost" size="sm" aria-label="Close dialog" onClick={onClose}>
          <CloseIcon size={16} />
          <span>Close</span>
        </Button>
      </div>
      <div className="px-6 py-5">{children}</div>
      {footer ? (
        <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-muted/40 px-6 py-3">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
