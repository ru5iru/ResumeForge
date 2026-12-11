import {
  createId,
  STANDARD_SECTION_KEYS,
  toCustomSectionKey,
  type CustomSectionsList,
  type ResumeDocument,
  type SectionKey,
} from '../../modules/core';
import {
  resumeRepository,
  type CreateResumeInput,
  type ResumeRepository,
  type StorageResult,
} from '../../modules/storage';
import { inferLinkLabel, type ImportReviewState } from './reviewModel';

export const RAW_IMPORT_NOTES_HEADING = 'Original Import Notes';

/**
 * Converts an ImportReviewState into a canonical CreateResumeInput containing ONLY
 * explicitly accepted (`decision === 'accepted'`) fields. Pending and rejected candidates
 * are excluded, and `retainRawText` controls whether raw lines are kept in a hidden section.
 */
export function buildCreateInputFromReview(state: ImportReviewState): CreateResumeInput {
  const fullName = state.fullName.decision === 'accepted' ? state.fullName.value.trim() : '';
  const email =
    state.email.decision === 'accepted' && state.email.value.trim().length > 0
      ? state.email.value.trim()
      : undefined;
  const phone =
    state.phone.decision === 'accepted' && state.phone.value.trim().length > 0
      ? state.phone.value.trim()
      : undefined;
  const location =
    state.location.decision === 'accepted' && state.location.value.trim().length > 0
      ? state.location.value.trim()
      : undefined;

  const links = state.links
    .filter((item) => item.decision === 'accepted' && item.value.trim().length > 0)
    .map((item) => ({
      id: createId(),
      label: item.label,
      url: item.value.trim(),
    }));

  const summary =
    state.summary && state.summary.decision === 'accepted' && state.summary.value.trim().length > 0
      ? state.summary.value.trim()
      : undefined;

  const experience = state.experience
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      company: value.company,
      role: value.role,
      ...(value.location !== undefined ? { location: value.location } : {}),
      ...(value.start !== undefined ? { start: value.start } : {}),
      ...(value.end !== undefined ? { end: value.end } : {}),
      current: value.current,
      bullets: value.bullets.map((bullet) => ({
        id: createId(),
        text: bullet.text,
      })),
    }));

  const education = state.education
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      institution: value.institution,
      qualification: value.qualification,
      ...(value.field !== undefined ? { field: value.field } : {}),
      ...(value.grade !== undefined ? { grade: value.grade } : {}),
      ...(value.start !== undefined ? { start: value.start } : {}),
      ...(value.end !== undefined ? { end: value.end } : {}),
    }));

  const skills = state.skills
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      label: value.label || 'Skills',
      items: value.items.map((text) => ({ id: createId(), text })),
    }));

  const projects = state.projects
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      title: value.title,
      ...(value.description !== undefined ? { description: value.description } : {}),
      technologies: value.technologies.map((text) => ({ id: createId(), text })),
      links: value.links.map((link, idx) => ({
        id: createId(),
        label: inferLinkLabel(link.url, idx),
        url: link.url,
      })),
      bullets: value.bullets.map((bullet) => ({
        id: createId(),
        text: bullet.text,
      })),
    }));

  const certifications = state.certifications
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      name: value.name,
      ...(value.issuer !== undefined ? { issuer: value.issuer } : {}),
      ...(value.issued !== undefined ? { issued: value.issued } : {}),
      ...(value.expires !== undefined ? { expires: value.expires } : {}),
      ...(value.url !== undefined ? { url: value.url } : {}),
    }));

  const achievements = state.achievements
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({ id: createId(), text: value.text }));

  const languages = state.languages
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({ id: createId(), text: value.text }));

  const publications = state.publications
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({ id: createId(), text: value.text }));

  const customSections: CustomSectionsList = state.customSections
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      heading: value.heading,
      entries: value.entries.map((entry) => ({ id: createId(), text: entry.text })),
    }));

  const hiddenSections: SectionKey[] = [];

  if (state.retainRawText) {
    const rawEntries = state.report.document.lines
      .filter((line) => !line.isBlank)
      .slice(0, 100)
      .map((line) => ({
        id: createId(),
        text: `L${line.lineNumber}: ${line.normalized.slice(0, 480)}`,
      }));

    if (rawEntries.length > 0) {
      const notesSectionId = createId();
      customSections.push({
        id: notesSectionId,
        heading: RAW_IMPORT_NOTES_HEADING,
        entries: rawEntries,
      });
      hiddenSections.push(toCustomSectionKey(notesSectionId));
    }
  }

  const sectionOrder: SectionKey[] = [
    ...STANDARD_SECTION_KEYS,
    ...customSections.map((section) => toCustomSectionKey(section.id)),
  ];

  const title = state.title.trim().length > 0 ? state.title.trim() : 'Imported Resume';

  return {
    title,
    contact: {
      fullName,
      ...(email !== undefined ? { email } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(location !== undefined ? { location } : {}),
      links,
    },
    ...(summary !== undefined ? { summary } : {}),
    experience,
    education,
    skills,
    projects,
    certifications,
    achievements,
    languages,
    publications,
    customSections,
    sectionOrder,
    hiddenSections,
  };
}

/**
 * Persists a newly created ResumeDocument containing ONLY user-approved fields from the review state.
 */
export async function commitReviewedImport(
  state: ImportReviewState,
  repository: Pick<ResumeRepository, 'create'> = resumeRepository,
): Promise<StorageResult<ResumeDocument>> {
  const input = buildCreateInputFromReview(state);
  return repository.create(input);
}
