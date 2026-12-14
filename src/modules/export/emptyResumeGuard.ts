import { toCustomSectionKey, type ResumeDocument, type SourceMode } from '../core';

export interface ResumeCompletenessAssessment {
  readonly missingName: boolean;
  readonly allSectionsEmpty: boolean;
  readonly needsWarning: boolean;
  readonly reasons: ReadonlyArray<string>;
  readonly summaryMessage: string | null;
}

export interface AssessResumeCompletenessOptions {
  readonly sourceMode?: SourceMode | undefined;
  readonly customSource?: string | undefined;
}

/**
 * Checks whether a resume is missing a full name or has no content in any visible section.
 * In custom LaTeX mode with non-empty source, structured completeness warnings are skipped
 * because the custom `.tex` owns the output.
 */
export function assessResumeCompleteness(
  document: ResumeDocument,
  options?: AssessResumeCompletenessOptions,
): ResumeCompletenessAssessment {
  if (options?.sourceMode === 'custom' && (options.customSource ?? '').trim().length > 0) {
    return {
      missingName: false,
      allSectionsEmpty: false,
      needsWarning: false,
      reasons: [],
      summaryMessage: null,
    };
  }

  const hidden = new Set(document.hiddenSections);
  const missingName = document.contact.fullName.trim().length === 0;

  const hasSummary = !hidden.has('summary') && (document.summary?.trim().length ?? 0) > 0;
  const hasExperience = !hidden.has('experience') && document.experience.length > 0;
  const hasEducation = !hidden.has('education') && document.education.length > 0;
  const hasSkills =
    !hidden.has('skills') && document.skills.some((group) => group.items.length > 0);
  const hasProjects = !hidden.has('projects') && document.projects.length > 0;
  const hasCertifications = !hidden.has('certifications') && document.certifications.length > 0;
  const hasAchievements = !hidden.has('achievements') && document.achievements.length > 0;
  const hasLanguages = !hidden.has('languages') && document.languages.length > 0;
  const hasPublications = !hidden.has('publications') && document.publications.length > 0;
  const hasCustomSections = document.customSections.some(
    (section) => !hidden.has(toCustomSectionKey(section.id)) && section.entries.length > 0,
  );

  const allSectionsEmpty = !(
    hasSummary ||
    hasExperience ||
    hasEducation ||
    hasSkills ||
    hasProjects ||
    hasCertifications ||
    hasAchievements ||
    hasLanguages ||
    hasPublications ||
    hasCustomSections
  );

  const reasons: string[] = [];
  if (missingName) {
    reasons.push('Your name is blank.');
  }
  if (allSectionsEmpty) {
    reasons.push(
      'All resume sections are empty (no summary, experience, education, skills, or other entries).',
    );
  }

  const needsWarning = reasons.length > 0;
  return {
    missingName,
    allSectionsEmpty,
    needsWarning,
    reasons,
    summaryMessage: needsWarning ? reasons.join(' ') : null,
  };
}
