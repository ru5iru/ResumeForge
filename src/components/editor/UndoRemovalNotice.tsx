import { useEffect, useRef } from 'react';
import { Button } from '../ui';
import { focusIfLost, focusPageHeading } from '../ui/focusIfLost';

export interface UndoRemovalNoticeProps {
  readonly notice: { readonly id?: number; readonly label: string } | null;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
  readonly disabled?: boolean;
}

/** Polite status line with an Undo button; renders nothing when there is nothing to undo. */
export function UndoRemovalNotice({ notice, onUndo, onDismiss, disabled }: UndoRemovalNoticeProps) {
  const container = useRef<HTMLDivElement>(null);
  const key = notice ? `${notice.id ?? 0}:${notice.label}` : null;
  useEffect(() => {
    if (key === null) return;
    return focusIfLost(() => container.current?.querySelector('button'));
  }, [key]);

  if (!notice) return null;
  return (
    <div
      ref={container}
      data-slot="undo-removal"
      className="mt-3 flex flex-wrap items-center gap-2 rounded-sm border border-border bg-surface-muted/60 px-3 py-2 text-sm text-text"
    >
      <p role="status" className="m-0">
        Removed {notice.label}.
      </p>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={disabled}
        onClick={() => {
          onUndo();
          focusPageHeading();
        }}
      >
        Undo
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => {
          onDismiss();
          focusPageHeading();
        }}
      >
        Dismiss
      </Button>
    </div>
  );
}
