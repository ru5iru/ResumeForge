/**
 * The resume that can still be brought back. Kept outside the dashboard component so
 * leaving the page and returning does not throw the Undo away (RF-254).
 */
import { useSyncExternalStore } from 'react';
import type { DeletedResumeBundle } from '../../modules/storage';

export const DELETE_UNDO_WINDOW_MS = 15_000;

let pending: DeletedResumeBundle | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setPendingDeleteUndo(bundle: DeletedResumeBundle | null): void {
  if (timer !== null) clearTimeout(timer);
  timer = bundle ? setTimeout(() => setPendingDeleteUndo(null), DELETE_UNDO_WINDOW_MS) : null;
  pending = bundle;
  listeners.forEach((listener) => listener());
}

export function usePendingDeleteUndo(): DeletedResumeBundle | null {
  const read = () => pending;
  return useSyncExternalStore(subscribe, read, read);
}
