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
export const UNASSIGNED_IMPORT_LINES_HEADING = 'Unassigned Import Lines';

/**
 * Counts how many candidate fields or sections have been explicitly accepted in the review state.
 */
export function countAcceptedReviewFields(state: ImportReviewState): number {
  let count = 0;
  if (state.fullName.decision === 'accepted' && state.fullName.value.trim().length > 0) count += 1;
  if (state.email.decision === 'accepted' && state.email.value.trim().length > 0) count += 1;
  if (state.phone.decision === 'accepted' && state.phone.value.trim().length > 0) count += 1;
  if (state.location.decision === 'accepted' && state.location.value.trim().length > 0) count += 1;
  count += state.links.filter((i) => i.decision === 'accepted' && i.value.trim().length > 0).length;
  if (
    state.summary &&
    state.summary.decision === 'accepted' &&
    state.summary.value.trim().length > 0
  )
    count += 1;
  count += state.experience.filter((i) => i.decision === 'accepted').length;
  count += state.education.filter((i) => i.decision === 'accepted').length;
  count += state.skills.filter((i) => i.decision === 'accepted').length;
  count += state.projects.filter((i) => i.decision === 'accepted').length;
  count += state.certifications.filter((i) => i.decision === 'accepted').length;
  count += state.volunteer.filter((i) => i.decision === 'accepted').length;
  count += state.achievements.filter((i) => i.decision === 'accepted').length;
  count += state.languages.filter((i) => i.decision === 'accepted').length;
  count += state.publications.filter((i) => i.decision === 'accepted').length;
  count += state.customSections.filter((i) => i.decision === 'accepted').length;
  count += state.unassignedLines.filter(
    (i) => i.decision === 'accepted' && i.value.trim().length > 0,
  ).length;
  return count;
}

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

  const rejectedUnassignedLineNumbers = new Set(
    state.unassignedLines
      .filter((item) => item.decision === 'rejected' && item.lineRange !== null)
      .map((item) => item.lineRange!.startLine),
  );

  const volunteer = state.volunteer
    .filter((item) => item.decision === 'accepted')
    .map(({ value }) => ({
      id: createId(),
      organization: value.company,
      role: value.role,
      ...(value.start !== undefined ? { start: value.start } : {}),
      ...(value.end !== undefined ? { end: value.end } : {}),
      current: value.current,
      bullets: value.bullets.map((bullet) => ({
        id: createId(),
        text: bullet.text,
      })),
    }));

  const carriedUnassigned = new Map<number, string>();
  for (const item of state.unassignedLines) {
    if (item.decision === 'accepted' && item.value.trim().length > 0) {
      const lineNum = item.lineRange?.startLine ?? carriedUnassigned.size + 1;
      carriedUnassigned.set(lineNum, item.value.trim());
    }
  }

  // Carry forward unparsed lines from accepted structured blocks unless explicitly rejected
  // or already captured in the block's edited fields.
  const collectBlockUnparsed = (
    unparsed: ReadonlyArray<{ readonly lineNumber: number; readonly normalized: string }>,
    filledFields: ReadonlyArray<string | undefined>,
  ) => {
    const filledLower = filledFields
      .filter((v): v is string => Boolean(v && v.trim().length > 0))
      .map((v) => v.trim().toLowerCase());

    for (const line of unparsed) {
      const trimmed = line.normalized.trim();
      if (!trimmed || rejectedUnassignedLineNumbers.has(line.lineNumber)) {
        continue;
      }
      const lower = trimmed.toLowerCase();
      const alreadyCaptured =
        filledLower.length > 0 && filledLower.every((part) => lower.includes(part));
      if (!alreadyCaptured && !carriedUnassigned.has(line.lineNumber)) {
        carriedUnassigned.set(line.lineNumber, trimmed);
      }
    }
  };

  for (const item of state.experience) {
    if (item.decision === 'accepted') {
      collectBlockUnparsed(item.value.unparsedLines, [item.value.company, item.value.role]);
    }
  }
  for (const item of state.education) {
    if (item.decision === 'accepted') {
      collectBlockUnparsed(item.value.unparsedLines, [
        item.value.institution,
        item.value.qualification,
      ]);
    }
  }
  for (const item of state.projects) {
    if (item.decision === 'accepted') {
      collectBlockUnparsed(item.value.unparsedLines, [item.value.title]);
    }
  }
  for (const item of state.certifications) {
    if (item.decision === 'accepted') {
      collectBlockUnparsed(item.value.unparsedLines, [item.value.name, item.value.issuer]);
    }
  }

  if (carriedUnassigned.size > 0) {
    const entries = Array.from(carriedUnassigned.entries())
      .sort(([a], [b]) => a - b)
      .slice(0, 100)
      .map(([lineNumber, text]) => ({
        id: createId(),
        text: `L${lineNumber}: ${text.slice(0, 480)}`,
      }));
    customSections.push({
      id: createId(),
      heading: UNASSIGNED_IMPORT_LINES_HEADING,
      entries,
    });
  }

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
    volunteer,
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
