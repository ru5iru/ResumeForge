import { toCustomSectionKey } from '../../modules/core';
import type { ResumeDocument } from '../../modules/core';
import type { EditorSectionId } from '../../modules/editor';

export interface EditorSectionNavItem {
  readonly id: EditorSectionId;
  readonly label: string;
}

export const STANDARD_EDITOR_SECTIONS: readonly EditorSectionNavItem[] = [
  { id: 'contact', label: 'Contact' },
  { id: 'summary', label: 'Summary' },
  { id: 'experience', label: 'Experience' },
  { id: 'education', label: 'Education' },
  { id: 'skills', label: 'Skills' },
  { id: 'projects', label: 'Projects' },
  { id: 'certifications', label: 'Certifications' },
  { id: 'volunteer', label: 'Volunteering' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'languages', label: 'Languages' },
  { id: 'publications', label: 'Publications' },
];

export function buildEditorSections(
  document?: ResumeDocument | null,
): readonly EditorSectionNavItem[] {
  if (!document || document.customSections.length === 0) {
    return STANDARD_EDITOR_SECTIONS;
  }

  const customItems: EditorSectionNavItem[] = document.customSections.map((section) => ({
    id: toCustomSectionKey(section.id),
    label: section.heading.trim() || 'Custom section',
  }));

  return [...STANDARD_EDITOR_SECTIONS, ...customItems];
}

export function getNextSectionIndex(
  currentIndex: number,
  key: string,
  count: number,
): number | null {
  if (count <= 0) {
    return null;
  }

  switch (key) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (currentIndex + 1) % count;
    case 'ArrowUp':
    case 'ArrowLeft':
      return (currentIndex - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
