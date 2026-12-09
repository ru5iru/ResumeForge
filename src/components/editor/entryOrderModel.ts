export type EntryMoveDirection = 'up' | 'down';

/**
 * Pure immutable reordering for repeatable section entries.
 * Preserves exact canonical IDs and entry payloads with zero accidental field mutations.
 */
export function reorderEntries<T extends { readonly id: string }>(
  entries: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= entries.length ||
    toIndex >= entries.length ||
    fromIndex === toIndex
  ) {
    return [...entries];
  }

  const next = [...entries];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export function moveEntryById<T extends { readonly id: string }>(
  entries: readonly T[],
  id: string,
  direction: EntryMoveDirection,
): T[] {
  const index = entries.findIndex((entry) => entry.id === id);
  if (index < 0) {
    return [...entries];
  }
  const target = direction === 'up' ? index - 1 : index + 1;
  return reorderEntries(entries, index, target);
}
