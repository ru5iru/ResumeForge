/**
 * Registry of editor input that is on screen but cannot be (or has not been) saved (RF-245).
 *
 * Editors only persist a form when every field validates, so one invalid field would
 * otherwise let a section switch or navigation drop all of that form's edits.
 * `section` input is lost when the editor section changes; `page` input only when the
 * editor itself is left.
 */
import { useEffect, useId, useSyncExternalStore } from 'react';

export type UnsavedInputScope = 'section' | 'page';

const entries = new Map<string, { scope: UnsavedInputScope; message: string }>();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** First problem holding input back, optionally limited to one scope. */
export function getUnsavedInputMessage(scope?: UnsavedInputScope): string | null {
  for (const entry of entries.values()) {
    if (!scope || entry.scope === scope) return entry.message;
  }
  return null;
}

export function clearUnsavedInput(): void {
  if (entries.size === 0) return;
  entries.clear();
  emit();
}

export function useUnsavedInputMessage(): string | null {
  const read = () => getUnsavedInputMessage();
  return useSyncExternalStore(subscribe, read, read);
}

/** Report this form's unsavable input; pass null once it is saved or valid. */
export function useUnsavedInput(message: string | null, scope: UnsavedInputScope = 'section') {
  const key = useId();
  useEffect(() => {
    if (message === null) return;
    entries.set(key, { scope, message });
    emit();
    return () => {
      entries.delete(key);
      emit();
    };
  }, [key, message, scope]);
}

/** Pulls the first readable string out of any editor validation result. */
export function firstErrorMessage(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    for (const [name, child] of Object.entries(value)) {
      if (name === 'ok') continue;
      const found = firstErrorMessage(child);
      if (found) return found;
    }
  }
  return null;
}

// Blank rows that were only just added hold nothing the user could lose.
function typedContent(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.map(typedContent).filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }
  if (value && typeof value === 'object') {
    const fields = Object.entries(value)
      .filter(([name]) => name !== 'id')
      .map(([name, child]) => [name, typedContent(child)] as const)
      .filter(([, child]) => child !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return fields.length > 0 ? Object.fromEntries(fields) : undefined;
  }
  return value === '' || value === false || value === null ? undefined : value;
}

/** True when `current` holds typed content that `initial` does not (or has lost some). */
export function hasTypedChanges(current: unknown, initial: unknown): boolean {
  return JSON.stringify(typedContent(current)) !== JSON.stringify(typedContent(initial));
}
