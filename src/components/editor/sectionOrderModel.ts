import type { ResumeDocument, SectionKey } from '../../modules/core';
import { buildEditorSections } from './editorSections';
import { getVisibleOrderedSections } from './sectionVisibilityModel';

export function reorderSections(
  sectionOrder: readonly SectionKey[],
  fromIndex: number,
  toIndex: number,
): SectionKey[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= sectionOrder.length ||
    toIndex >= sectionOrder.length ||
    fromIndex === toIndex
  ) {
    return [...sectionOrder];
  }

  const next = [...sectionOrder];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export interface OrderedSourceSection {
  readonly key: SectionKey;
  readonly heading: string;
}

/**
 * Applies canonical `sectionOrder` and omits `hiddenSections` to produce the exact
 * section sequence for source/LaTeX generation and preview outlines.
 */
export function buildOrderedSourceOutline(
  document: ResumeDocument,
): readonly OrderedSourceSection[] {
  const labels = new Map(
    buildEditorSections(document).map((item) => [item.id, item.label] as const),
  );
  return getVisibleOrderedSections(document).map((key) => ({
    key,
    heading: labels.get(key) ?? key,
  }));
}
