import {
  suggestUnlabeledCertification,
  suggestUnlabeledEducation,
  suggestUnlabeledExperience,
  suggestUnlabeledName,
  suggestUnlabeledProject,
  type CertificationCandidate,
  type CustomSectionCandidate,
  type EducationCandidate,
  type ExperienceCandidate,
  type ParseResumeReport,
  type ProjectCandidate,
  type SkillGroupCandidate,
  type SourceLineRange,
  type TextEntryCandidate,
} from '../../modules/parser';

export type ReviewDecision = 'pending' | 'accepted' | 'rejected';

export interface ReviewedItem<T> {
  readonly id: string;
  readonly label: string;
  readonly value: T;
  readonly ambiguous: boolean;
  readonly decision: ReviewDecision;
  readonly lineRange: SourceLineRange | null;
}

export function inferLinkLabel(url: string, fallbackIndex: number): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'github.com' || host.endsWith('.github.com')) return 'GitHub';
    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) return 'LinkedIn';
    if (host === 'gitlab.com' || host.endsWith('.gitlab.com')) return 'GitLab';
    if (host === 'bitbucket.org' || host.endsWith('.bitbucket.org')) return 'Bitbucket';
    return 'Website';
  } catch {
    return `Link ${fallbackIndex + 1}`;
  }
}

function summarizeTextEntry(text: string, fallback: string): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) return fallback;
  return trimmed.length > 90 ? `${trimmed.slice(0, 87)}...` : trimmed;
}

export interface ImportReviewState {
  readonly report: ParseResumeReport;
  readonly title: string;
  readonly retainRawText: boolean;
  readonly fullName: ReviewedItem<string>;
  readonly email: ReviewedItem<string>;
  readonly phone: ReviewedItem<string>;
  readonly location: ReviewedItem<string>;
  readonly links: ReadonlyArray<ReviewedItem<string>>;
  readonly summary: ReviewedItem<string> | null;
  readonly experience: ReadonlyArray<ReviewedItem<ExperienceCandidate>>;
  readonly education: ReadonlyArray<ReviewedItem<EducationCandidate>>;
  readonly skills: ReadonlyArray<ReviewedItem<SkillGroupCandidate>>;
  readonly projects: ReadonlyArray<ReviewedItem<ProjectCandidate>>;
  readonly certifications: ReadonlyArray<ReviewedItem<CertificationCandidate>>;
  readonly volunteer: ReadonlyArray<ReviewedItem<ExperienceCandidate>>;
  readonly achievements: ReadonlyArray<ReviewedItem<TextEntryCandidate>>;
  readonly languages: ReadonlyArray<ReviewedItem<TextEntryCandidate>>;
  readonly publications: ReadonlyArray<ReviewedItem<TextEntryCandidate>>;
  readonly customSections: ReadonlyArray<ReviewedItem<CustomSectionCandidate>>;
  readonly unassignedLines: ReadonlyArray<ReviewedItem<string>>;
}

/**
 * Builds an initial review state from a ParseResumeReport.
 * Ambiguous fields (multiple candidates, missing labels, or blocks with unparsed lines)
 * are explicitly flagged `ambiguous: true` and NEVER silently accepted or pre-filled with guesses.
 */
export function createInitialReviewState(report: ParseResumeReport): ImportReviewState {
  const { candidates } = report;

  const singleName = candidates.names.length === 1 ? candidates.names[0] : undefined;
  const suggestedName =
    candidates.names.length === 0 ? suggestUnlabeledName(report.unparsedLines) : null;
  const fullName: ReviewedItem<string> = {
    id: 'contact.fullName',
    label: 'Full name',
    value: singleName ? singleName.value : suggestedName ? suggestedName.value : '',
    ambiguous: candidates.names.length !== 1,
    decision: 'pending',
    lineRange: singleName ? singleName.lineRange : suggestedName ? suggestedName.lineRange : null,
  };

  const singleEmail = candidates.emails.length === 1 ? candidates.emails[0] : undefined;
  const email: ReviewedItem<string> = {
    id: 'contact.email',
    label: 'Email',
    value: singleEmail ? singleEmail.value : '',
    ambiguous: candidates.emails.length > 1,
    decision: 'pending',
    lineRange: singleEmail ? singleEmail.lineRange : null,
  };

  const singlePhone = candidates.phones.length === 1 ? candidates.phones[0] : undefined;
  const phone: ReviewedItem<string> = {
    id: 'contact.phone',
    label: 'Phone',
    value: singlePhone ? singlePhone.value : '',
    ambiguous: candidates.phones.length > 1,
    decision: 'pending',
    lineRange: singlePhone ? singlePhone.lineRange : null,
  };

  const singleLocation = candidates.locations.length === 1 ? candidates.locations[0] : undefined;
  const location: ReviewedItem<string> = {
    id: 'contact.location',
    label: 'Location',
    value: singleLocation ? singleLocation.value : '',
    ambiguous: candidates.locations.length > 1,
    decision: 'pending',
    lineRange: singleLocation ? singleLocation.lineRange : null,
  };

  const unassignedByLine = new Map<number, string>();
  for (const line of report.unparsedLines) {
    if (line.normalized.trim().length > 0) {
      unassignedByLine.set(line.lineNumber, line.normalized.trim());
    }
  }
  const blockUnparsedSources = [
    ...candidates.experience.flatMap((item) => item.unparsedLines),
    ...candidates.education.flatMap((item) => item.unparsedLines),
    ...candidates.projects.flatMap((item) => item.unparsedLines),
    ...candidates.certifications.flatMap((item) => item.unparsedLines),
  ];
  for (const line of blockUnparsedSources) {
    if (line.normalized.trim().length > 0 && !unassignedByLine.has(line.lineNumber)) {
      unassignedByLine.set(line.lineNumber, line.normalized.trim());
    }
  }
  const unassignedLines: ReadonlyArray<ReviewedItem<string>> = Array.from(
    unassignedByLine.entries(),
  )
    .sort(([a], [b]) => a - b)
    .map(([lineNumber, text]) => ({
      id: `unassigned.${lineNumber}`,
      label: summarizeTextEntry(text, `Line ${lineNumber}`),
      value: text,
      ambiguous: true,
      decision: 'pending',
      lineRange: { startLine: lineNumber, endLine: lineNumber },
    }));

  return {
    report,
    title: singleName ? `${singleName.value} Resume` : 'Imported Resume',
    retainRawText: false,
    fullName,
    email,
    phone,
    location,
    links: candidates.urls.map((url, idx) => ({
      id: `contact.link.${idx}`,
      label: inferLinkLabel(url.value, idx),
      value: url.value,
      ambiguous: false,
      decision: 'pending',
      lineRange: url.lineRange,
    })),
    summary: candidates.summary
      ? {
          id: 'summary',
          label: 'Summary',
          value: candidates.summary.text,
          ambiguous: false,
          decision: 'pending',
          lineRange: candidates.summary.lineRange,
        }
      : null,
    experience: candidates.experience.map((item, idx) => {
      const suggestion = suggestUnlabeledExperience(item);
      const merged: ExperienceCandidate = suggestion
        ? {
            ...item,
            role: suggestion.role,
            company: suggestion.company,
            ...(suggestion.start && !item.start ? { start: suggestion.start } : {}),
            ...(suggestion.end && !item.end ? { end: suggestion.end } : {}),
            ...(suggestion.current !== undefined && !item.current
              ? { current: suggestion.current }
              : {}),
          }
        : item;
      return {
        id: `experience.${idx}`,
        label: merged.company || merged.role || `Experience block ${idx + 1}`,
        value: merged,
        ambiguous:
          suggestion !== null ||
          item.company.length === 0 ||
          item.role.length === 0 ||
          item.unparsedLines.length > 0,
        decision: 'pending',
        lineRange: item.lineRange,
      };
    }),
    education: candidates.education.map((item, idx) => {
      const suggestion = suggestUnlabeledEducation(item);
      const merged: EducationCandidate = suggestion
        ? {
            ...item,
            qualification: suggestion.qualification,
            institution: suggestion.institution,
            ...(suggestion.start && !item.start ? { start: suggestion.start } : {}),
            ...(suggestion.end && !item.end ? { end: suggestion.end } : {}),
          }
        : item;
      return {
        id: `education.${idx}`,
        label: merged.institution || merged.qualification || `Education block ${idx + 1}`,
        value: merged,
        ambiguous:
          suggestion !== null ||
          item.institution.length === 0 ||
          item.qualification.length === 0 ||
          item.unparsedLines.length > 0,
        decision: 'pending',
        lineRange: item.lineRange,
      };
    }),
    skills: candidates.skills.map((group, idx) => ({
      id: `skills.${idx}`,
      label: group.label || `Skill group ${idx + 1}`,
      value: group,
      ambiguous: group.label.length === 0,
      decision: 'pending',
      lineRange: group.lineRange,
    })),
    projects: candidates.projects.map((project, idx) => {
      const suggestion = suggestUnlabeledProject(project);
      const merged: ProjectCandidate = suggestion
        ? {
            ...project,
            title: suggestion.title,
            ...(suggestion.description && !project.description
              ? { description: suggestion.description }
              : {}),
          }
        : project;
      return {
        id: `projects.${idx}`,
        label: merged.title || `Project block ${idx + 1}`,
        value: merged,
        ambiguous:
          suggestion !== null || project.title.length === 0 || project.unparsedLines.length > 0,
        decision: 'pending',
        lineRange: project.lineRange,
      };
    }),
    certifications: candidates.certifications.map((cert, idx) => {
      const suggestion = suggestUnlabeledCertification(cert);
      const merged: CertificationCandidate = suggestion
        ? {
            ...cert,
            name: suggestion.name,
            ...(suggestion.issuer && !cert.issuer ? { issuer: suggestion.issuer } : {}),
            ...(suggestion.issued && !cert.issued ? { issued: suggestion.issued } : {}),
          }
        : cert;
      return {
        id: `certifications.${idx}`,
        label: merged.name || `Certification block ${idx + 1}`,
        value: merged,
        ambiguous: suggestion !== null || cert.name.length === 0 || cert.unparsedLines.length > 0,
        decision: 'pending',
        lineRange: cert.lineRange,
      };
    }),
    volunteer: candidates.volunteer.map((block, idx) => ({
      id: `volunteer.${idx}`,
      label: block.role || block.company || `Volunteer ${idx + 1}`,
      value: block,
      ambiguous: block.unparsedLines.length > 0 || (!block.company && !block.role),
      decision: 'pending',
      lineRange: block.lineRange,
    })),
    achievements: candidates.achievements.map((entry, idx) => ({
      id: `achievements.${idx}`,
      label: summarizeTextEntry(entry.text, `Achievement ${idx + 1}`),
      value: entry,
      ambiguous: false,
      decision: 'pending',
      lineRange: entry.lineRange,
    })),
    languages: candidates.languages.map((entry, idx) => ({
      id: `languages.${idx}`,
      label: summarizeTextEntry(entry.text, `Language ${idx + 1}`),
      value: entry,
      ambiguous: false,
      decision: 'pending',
      lineRange: entry.lineRange,
    })),
    publications: candidates.publications.map((entry, idx) => ({
      id: `publications.${idx}`,
      label: summarizeTextEntry(entry.text, `Publication ${idx + 1}`),
      value: entry,
      ambiguous: false,
      decision: 'pending',
      lineRange: entry.lineRange,
    })),
    customSections: candidates.customSections.map((section, idx) => ({
      id: `custom.${idx}`,
      label: section.heading,
      value: section,
      ambiguous: true,
      decision: 'pending',
      lineRange: section.lineRange,
    })),
    unassignedLines,
  };
}

function autoAcceptItem<T>(item: ReviewedItem<T>, hasValue: boolean): ReviewedItem<T> {
  if (item.ambiguous || !hasValue || item.decision !== 'pending') {
    return item;
  }
  return { ...item, decision: 'accepted' };
}

/**
 * Convenience helper that accepts only unambiguous non-empty pending items.
 * Explicitly leaves every `ambiguous: true` item as `'pending'` so no ambiguous field is silently applied.
 */
export function acceptAllUnambiguous(state: ImportReviewState): ImportReviewState {
  return {
    ...state,
    fullName: autoAcceptItem(state.fullName, state.fullName.value.trim().length > 0),
    email: autoAcceptItem(state.email, state.email.value.trim().length > 0),
    phone: autoAcceptItem(state.phone, state.phone.value.trim().length > 0),
    location: autoAcceptItem(state.location, state.location.value.trim().length > 0),
    links: state.links.map((item) => autoAcceptItem(item, item.value.trim().length > 0)),
    summary: state.summary
      ? autoAcceptItem(state.summary, state.summary.value.trim().length > 0)
      : null,
    experience: state.experience.map((item) => autoAcceptItem(item, true)),
    education: state.education.map((item) => autoAcceptItem(item, true)),
    skills: state.skills.map((item) => autoAcceptItem(item, item.value.items.length > 0)),
    projects: state.projects.map((item) => autoAcceptItem(item, true)),
    certifications: state.certifications.map((item) => autoAcceptItem(item, true)),
    volunteer: state.volunteer.map((item) => autoAcceptItem(item, true)),
    achievements: state.achievements.map((item) => autoAcceptItem(item, true)),
    languages: state.languages.map((item) => autoAcceptItem(item, true)),
    publications: state.publications.map((item) => autoAcceptItem(item, true)),
    customSections: state.customSections, // Always ambiguous -> never auto-accepted
    unassignedLines: state.unassignedLines, // Always ambiguous -> never auto-accepted
  };
}
