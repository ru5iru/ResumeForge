import { isReversedDateRange } from '../../modules/core';
import type { PartialDate, ResumeDocument, SectionKey } from '../../modules/core';

export const LONG_BULLET_THRESHOLD = 180;

export type SuggestionKind = 'duplicate_bullet' | 'inconsistent_date' | 'long_bullet';

export interface EditorSuggestion {
  readonly id: string;
  readonly kind: SuggestionKind;
  readonly section: SectionKey;
  readonly targetLabel: string;
  readonly message: string;
}

function normalizeBulletForDuplicateCheck(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function getDatePrecision(date: PartialDate | undefined): 'month' | 'year' | null {
  if (!date) {
    return null;
  }
  return date.month !== undefined ? 'month' : 'year';
}

/**
 * Pure, deterministic, read-only analyzer producing advisory warnings for duplicate bullets,
 * inconsistent date precision/chronology, and overly long bullets.
 * Never mutates the document, never auto-rewrites copy, and never invents metrics.
 */
export function analyzeResumeSuggestions(
  document: Readonly<ResumeDocument>,
): readonly EditorSuggestion[] {
  const suggestions: EditorSuggestion[] = [];
  const seenBullets = new Map<string, string>();

  // 1. Experience bullets (duplicates + length) and date precision/chronology
  const expPrecisions = new Set<'month' | 'year'>();
  document.experience.forEach((entry, entryIndex) => {
    const label = entry.role.trim() || entry.company.trim() || `Experience role ${entryIndex + 1}`;

    const startPrec = getDatePrecision(entry.start);
    const endPrec = getDatePrecision(entry.end);
    if (startPrec) expPrecisions.add(startPrec);
    if (endPrec) expPrecisions.add(endPrec);

    if (isReversedDateRange(entry.start, entry.end)) {
      suggestions.push({
        id: `inconsistent-date-exp-reversed-${entry.id}`,
        kind: 'inconsistent_date',
        section: 'experience',
        targetLabel: label,
        message: `${label}: end date precedes start date.`,
      });
    }

    entry.bullets.forEach((bullet, bulletIndex) => {
      const trimmed = bullet.text.trim();
      if (trimmed.length === 0) {
        return;
      }

      if (trimmed.length > LONG_BULLET_THRESHOLD) {
        suggestions.push({
          id: `long-bullet-exp-${bullet.id}`,
          kind: 'long_bullet',
          section: 'experience',
          targetLabel: label,
          message: `${label} (bullet ${bulletIndex + 1}): ${trimmed.length} characters exceeds ${LONG_BULLET_THRESHOLD}-character readability guideline; consider tightening manually.`,
        });
      }

      const normalized = normalizeBulletForDuplicateCheck(trimmed);
      const firstLocation = seenBullets.get(normalized);
      if (firstLocation !== undefined) {
        suggestions.push({
          id: `duplicate-bullet-exp-${bullet.id}`,
          kind: 'duplicate_bullet',
          section: 'experience',
          targetLabel: label,
          message: `${label} (bullet ${bulletIndex + 1}): duplicates a bullet already used in ${firstLocation}.`,
        });
      } else {
        seenBullets.set(normalized, label);
      }
    });
  });

  if (expPrecisions.size > 1) {
    suggestions.push({
      id: 'inconsistent-date-exp-precision',
      kind: 'inconsistent_date',
      section: 'experience',
      targetLabel: 'Experience dates',
      message:
        'Experience mixes year-only dates and month+year dates; consider using consistent date precision.',
    });
  }

  // 2. Education date precision/chronology
  const eduPrecisions = new Set<'month' | 'year'>();
  document.education.forEach((entry, entryIndex) => {
    const label = entry.institution.trim() || `Education ${entryIndex + 1}`;
    const startPrec = getDatePrecision(entry.start);
    const endPrec = getDatePrecision(entry.end);
    if (startPrec) eduPrecisions.add(startPrec);
    if (endPrec) eduPrecisions.add(endPrec);

    if (isReversedDateRange(entry.start, entry.end)) {
      suggestions.push({
        id: `inconsistent-date-edu-reversed-${entry.id}`,
        kind: 'inconsistent_date',
        section: 'education',
        targetLabel: label,
        message: `${label}: end date precedes start date.`,
      });
    }
  });

  if (eduPrecisions.size > 1) {
    suggestions.push({
      id: 'inconsistent-date-edu-precision',
      kind: 'inconsistent_date',
      section: 'education',
      targetLabel: 'Education dates',
      message:
        'Education mixes year-only dates and month+year dates; consider using consistent date precision.',
    });
  }

  // 3. Project bullets (duplicates + length)
  document.projects.forEach((project, projectIndex) => {
    const label = project.title.trim() || `Project ${projectIndex + 1}`;
    project.bullets.forEach((bullet, bulletIndex) => {
      const trimmed = bullet.text.trim();
      if (trimmed.length === 0) {
        return;
      }

      if (trimmed.length > LONG_BULLET_THRESHOLD) {
        suggestions.push({
          id: `long-bullet-proj-${bullet.id}`,
          kind: 'long_bullet',
          section: 'projects',
          targetLabel: label,
          message: `${label} (bullet ${bulletIndex + 1}): ${trimmed.length} characters exceeds ${LONG_BULLET_THRESHOLD}-character readability guideline; consider tightening manually.`,
        });
      }

      const normalized = normalizeBulletForDuplicateCheck(trimmed);
      const firstLocation = seenBullets.get(normalized);
      if (firstLocation !== undefined) {
        suggestions.push({
          id: `duplicate-bullet-proj-${bullet.id}`,
          kind: 'duplicate_bullet',
          section: 'projects',
          targetLabel: label,
          message: `${label} (bullet ${bulletIndex + 1}): duplicates a bullet already used in ${firstLocation}.`,
        });
      } else {
        seenBullets.set(normalized, label);
      }
    });
  });

  return suggestions;
}
