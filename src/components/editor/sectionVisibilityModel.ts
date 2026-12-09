import type { ResumeDocument, SectionKey } from '../../modules/core';

export function isSectionHidden(
  hiddenSections: readonly SectionKey[],
  sectionKey: SectionKey,
): boolean {
  return hiddenSections.includes(sectionKey);
}

export function toggleSectionVisibility(
  hiddenSections: readonly SectionKey[],
  sectionKey: SectionKey,
): SectionKey[] {
  if (hiddenSections.includes(sectionKey)) {
    return hiddenSections.filter((key) => key !== sectionKey);
  }
  return [...hiddenSections, sectionKey];
}

/**
 * Pure output selector that returns only visible sections in canonical `sectionOrder`,
 * omitting hidden sections from generated output without altering stored section data.
 */
export function getVisibleOrderedSections(
  document: Pick<ResumeDocument, 'sectionOrder' | 'hiddenSections'>,
): SectionKey[] {
  const hiddenSet = new Set<SectionKey>(document.hiddenSections);
  return document.sectionOrder.filter((key) => !hiddenSet.has(key));
}
