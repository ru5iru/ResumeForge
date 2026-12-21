import { useEffect, useId, useRef, useState } from 'react';
import { Button, cn } from '../ui';

export interface EditorExportMenuItem {
  readonly id: string;
  readonly label: string;
  /** Full accessible name when the visible label is shorter (for example "Export backup of <title>"). */
  readonly ariaLabel?: string;
  readonly loading?: boolean;
  readonly onSelect: () => void;
}

export interface EditorExportMenuProps {
  readonly items: readonly EditorExportMenuItem[];
}

/**
 * Compact "Export" disclosure for the editor toolbar (RF-303). It groups the secondary export
 * actions behind one button instead of three always-visible ones. It is a plain disclosure, not an
 * ARIA menu: every action stays a normal button reachable with Tab, Escape closes it and returns
 * focus to the trigger, and clicking elsewhere or tabbing out closes it.
 */
export function EditorExportMenu({ items }: EditorExportMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      data-slot="editor-export-menu"
      className="relative"
      onBlur={(event) => {
        // Close when focus leaves the whole menu (Tab past the last action or Shift+Tab back).
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <Button
        ref={triggerRef}
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        Export
        <span aria-hidden="true" className={cn('text-[10px] leading-none', open && 'rotate-180')}>
          ▼
        </span>
      </Button>
      {open ? (
        <div
          id={panelId}
          data-slot="editor-export-menu-panel"
          className="absolute right-0 z-30 mt-1 flex min-w-56 flex-col gap-0.5 rounded-md border border-border bg-surface p-1 shadow-lg"
        >
          {items.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              size="sm"
              loading={item.loading === true}
              {...(item.ariaLabel ? { 'aria-label': item.ariaLabel } : {})}
              className="justify-start"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
