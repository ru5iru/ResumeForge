import { isReversedDateRange } from '../../modules/core';
import type { PartialDate, ResumeDocument, SectionKey } from '../../modules/core';

export const LONG_BULLET_THRESHOLD = 180;
export const SHORT_BULLET_THRESHOLD = 20;
export const MAX_RECOMMENDED_BULLETS_PER_ROLE = 8;

export type SuggestionKind =
  | 'duplicate_bullet'
  | 'inconsistent_date'
  | 'long_bullet'
  | 'mixed_bullet_punctuation'
  | 'tense_mismatch'
  | 'too_many_bullets'
  | 'short_bullet';

export interface EditorSuggestion {
  readonly id: string;
  readonly kind: SuggestionKind;
  readonly section: SectionKey;
  readonly targetLabel: string;
  readonly message: string;
}

const PRESENT_LEAD_VERBS = new Set([
  'architect',
  'architects',
  'build',
  'builds',
  'coordinate',
  'coordinates',
  'create',
  'creates',
  'deliver',
  'delivers',
  'design',
  'designs',
  'develop',
  'develops',
  'drive',
  'drives',
  'implement',
  'implements',
  'lead',
  'leads',
  'maintain',
  'maintains',
  'manage',
  'manages',
  'mentor',
  'mentors',
  'operate',
  'operates',
  'oversee',
  'oversees',
  'own',
  'owns',
  'scale',
  'scales',
  'support',
  'supports',
  'write',
  'writes',
]);

const PAST_LEAD_VERBS = new Set([
  'architected',
  'automated',
  'built',
  'coordinated',
  'created',
  'delivered',
  'designed',
  'developed',
  'drove',
  'established',
  'implemented',
  'improved',
  'launched',
  'led',
  'maintained',
  'managed',
  'mentored',
  'migrated',
  'operated',
  'oversaw',
  'owned',
  'reduced',
  'scaled',
  'shipped',
  'supported',
  'wrote',
]);

/**
 * Returns true only when the string contains at least one letter and every
 * letter belongs to the Latin script (so writing heuristics never run on
 * non-Latin text such as Sinhala, CJK, Cyrillic, Arabic, or Devanagari).
 */
export function isLatinScriptText(text: string): boolean {
  const letters = text.match(/\p{Letter}/gu);
  if (!letters || letters.length === 0) {
    return false;
  }
  return letters.every((ch) => /\p{Script=Latin}/u.test(ch));
}

function extractLeadingWord(text: string): string | null {
  const match = /^([A-Za-z]+)\b/.exec(text.trim());
  return match?.[1] ?? null;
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
 * inconsistent date precision/chronology, overly long/short bullets, mixed bullet endings,
 * excessive bullets per role, and English past/present tense disagreement.
 * Never mutates the document, never auto-rewrites copy, never invents metrics, and skips
 * writing rules on non-Latin text.
 */
export function analyzeResumeSuggestions(
  document: Readonly<ResumeDocument>,
): readonly EditorSuggestion[] {
  const suggestions: EditorSuggestion[] = [];
  const seenBullets = new Map<string, string>();
  let latinBulletsWithPeriod = 0;
  let latinBulletsWithoutPeriod = 0;

  function recordPunctuationStyle(trimmed: string): void {
    if (!isLatinScriptText(trimmed)) {
      return;
    }
    if (trimmed.endsWith('.')) {
      latinBulletsWithPeriod += 1;
    } else if (!/[!?]$/.test(trimmed)) {
      latinBulletsWithoutPeriod += 1;
    }
  }

  // 1. Experience bullets (duplicates, length, short, too many, tense, punctuation) and date precision/chronology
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

    let latinBulletCountForRole = 0;
    const isPastRole = !entry.current && Boolean(entry.end || entry.start);

    entry.bullets.forEach((bullet, bulletIndex) => {
      const trimmed = bullet.text.trim();
      if (trimmed.length === 0) {
        return;
      }

      const isLatin = isLatinScriptText(trimmed);
      if (isLatin) {
        latinBulletCountForRole += 1;
        recordPunctuationStyle(trimmed);

        if (trimmed.length > LONG_BULLET_THRESHOLD) {
          suggestions.push({
            id: `long-bullet-exp-${bullet.id}`,
            kind: 'long_bullet',
            section: 'experience',
            targetLabel: label,
            message: `${label} (bullet ${bulletIndex + 1}): ${trimmed.length} characters exceeds ${LONG_BULLET_THRESHOLD}-character readability guideline; consider tightening manually.`,
          });
        } else if (trimmed.length < SHORT_BULLET_THRESHOLD) {
          suggestions.push({
            id: `short-bullet-exp-${bullet.id}`,
            kind: 'short_bullet',
            section: 'experience',
            targetLabel: label,
            message: `${label} (bullet ${bulletIndex + 1}): very short bullet (${trimmed.length} characters); consider adding concrete context or outcome.`,
          });
        }

        const leadWord = extractLeadingWord(trimmed);
        if (leadWord) {
          const lowerLead = leadWord.toLowerCase();
          if (isPastRole && PRESENT_LEAD_VERBS.has(lowerLead)) {
            suggestions.push({
              id: `tense-mismatch-exp-${bullet.id}`,
              kind: 'tense_mismatch',
              section: 'experience',
              targetLabel: label,
              message: `${label} (bullet ${bulletIndex + 1}): past role starts with present-tense verb "${leadWord}" (English advisory).`,
            });
          } else if (entry.current && PAST_LEAD_VERBS.has(lowerLead)) {
            suggestions.push({
              id: `tense-mismatch-exp-${bullet.id}`,
              kind: 'tense_mismatch',
              section: 'experience',
              targetLabel: label,
              message: `${label} (bullet ${bulletIndex + 1}): current role starts with past-tense verb "${leadWord}" (English advisory; dismiss if describing a completed milestone).`,
            });
          }
        }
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

    if (latinBulletCountForRole > MAX_RECOMMENDED_BULLETS_PER_ROLE) {
      suggestions.push({
        id: `too-many-bullets-exp-${entry.id}`,
        kind: 'too_many_bullets',
        section: 'experience',
        targetLabel: label,
        message: `${label}: ${latinBulletCountForRole} bullets exceeds the ${MAX_RECOMMENDED_BULLETS_PER_ROLE}-bullet readability guideline; consider trimming to the strongest points.`,
      });
    }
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

  // 3. Project bullets (duplicates, length, short, punctuation)
  document.projects.forEach((project, projectIndex) => {
    const label = project.title.trim() || `Project ${projectIndex + 1}`;
    project.bullets.forEach((bullet, bulletIndex) => {
      const trimmed = bullet.text.trim();
      if (trimmed.length === 0) {
        return;
      }

      if (isLatinScriptText(trimmed)) {
        recordPunctuationStyle(trimmed);

        if (trimmed.length > LONG_BULLET_THRESHOLD) {
          suggestions.push({
            id: `long-bullet-proj-${bullet.id}`,
            kind: 'long_bullet',
            section: 'projects',
            targetLabel: label,
            message: `${label} (bullet ${bulletIndex + 1}): ${trimmed.length} characters exceeds ${LONG_BULLET_THRESHOLD}-character readability guideline; consider tightening manually.`,
          });
        } else if (trimmed.length < SHORT_BULLET_THRESHOLD) {
          suggestions.push({
            id: `short-bullet-proj-${bullet.id}`,
            kind: 'short_bullet',
            section: 'projects',
            targetLabel: label,
            message: `${label} (bullet ${bulletIndex + 1}): very short bullet (${trimmed.length} characters); consider adding concrete context or outcome.`,
          });
        }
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

  if (latinBulletsWithPeriod > 0 && latinBulletsWithoutPeriod > 0) {
    suggestions.push({
      id: 'mixed-bullet-punctuation',
      kind: 'mixed_bullet_punctuation',
      section: 'experience',
      targetLabel: 'Bullet punctuation',
      message: `Bullets mix period endings (${latinBulletsWithPeriod}) and no-period endings (${latinBulletsWithoutPeriod}); consider using one style consistently.`,
    });
  }

  return suggestions;
}
