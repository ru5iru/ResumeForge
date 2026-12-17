import { useCallback, useState } from 'react';

interface RemovalNotice {
  /** Tells two removals with the same label apart. */
  readonly id: number;
  readonly label: string;
  readonly restore: () => void;
}

export interface RemovalUndo<S> {
  readonly notice: { readonly id?: number; readonly label: string } | null;
  /** Remembers `snapshot` (state before removal), applies the removal, and offers Undo. */
  readonly remove: (label: string, snapshot: S, apply: () => void) => void;
  readonly undo: () => void;
  readonly dismiss: () => void;
}

/**
 * Lets an editor offer Undo after an entry is removed from a draft list.
 * The editor passes a function that puts a previous snapshot of its state back.
 */
export function useRemovalUndo<S>(restoreState: (snapshot: S) => void): RemovalUndo<S> {
  const [notice, setNotice] = useState<RemovalNotice | null>(null);

  const remove = useCallback(
    (label: string, snapshot: S, apply: () => void) => {
      apply();
      setNotice((previous) => ({
        id: (previous?.id ?? 0) + 1,
        label,
        restore: () => restoreState(snapshot),
      }));
    },
    [restoreState],
  );
  const undo = useCallback(() => {
    notice?.restore();
    setNotice(null);
  }, [notice]);
  const dismiss = useCallback(() => setNotice(null), []);

  return { notice: notice ? { id: notice.id, label: notice.label } : null, remove, undo, dismiss };
}
