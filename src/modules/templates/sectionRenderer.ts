import { isSectionEmpty, toCustomSectionKey } from '../core';
import type { CustomSection, ResumeDocument, SectionKey, StandardSectionKey } from '../core';
import { getDocumentLanguageStrings } from './documentLanguage';
import { escapeLatexInline } from './escapeLatex';
import { applyHeadingColor } from './colorPalette';
import { headingGapLatex } from './spacingOverrides';

export const STANDARD_SECTION_HEADINGS: Readonly<Record<StandardSectionKey, string>> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  volunteer: 'Volunteering & Leadership',
  achievements: 'Achievements',
  languages: 'Languages',
  publications: 'Publications',
};

export interface ResolvedSection {
  readonly key: SectionKey;
  readonly heading: string;
  readonly escapedHeading: string;
  readonly customSection?: CustomSection;
}

function findCustomSection(document: ResumeDocument, key: SectionKey): CustomSection | undefined {
  return document.customSections.find((section) => toCustomSectionKey(section.id) === key);
}

export function hasRenderableSectionContent(document: ResumeDocument, key: SectionKey): boolean {
  switch (key) {
    case 'summary':
      return Boolean(document.summary && document.summary.trim().length > 0);
    case 'experience':
      return document.experience.some(
        (entry) =>
          entry.company.trim().length > 0 ||
          entry.role.trim().length > 0 ||
          entry.bullets.some((bullet) => bullet.text.trim().length > 0),
      );
    case 'education':
      return document.education.some(
        (entry) =>
          entry.institution.trim().length > 0 ||
          entry.qualification.trim().length > 0 ||
          (entry.field?.trim().length ?? 0) > 0,
      );
    case 'skills':
      return document.skills.some(
        (category) =>
          category.label.trim().length > 0 ||
          category.items.some((item) => item.text.trim().length > 0),
      );
    case 'projects':
      return document.projects.some(
        (project) =>
          project.title.trim().length > 0 ||
          (project.description?.trim().length ?? 0) > 0 ||
          project.bullets.some((bullet) => bullet.text.trim().length > 0),
      );
    case 'certifications':
      return document.certifications.some((cert) => cert.name.trim().length > 0);
    case 'volunteer':
      return document.volunteer.some(
        (entry) =>
          entry.organization.trim().length > 0 ||
          entry.role.trim().length > 0 ||
          entry.bullets.some((bullet) => bullet.text.trim().length > 0),
      );
    case 'achievements':
      return !isSectionEmpty(document.achievements);
    case 'languages':
      return !isSectionEmpty(document.languages);
    case 'publications':
      return !isSectionEmpty(document.publications);
    default: {
      const custom = findCustomSection(document, key);
      if (!custom) {
        return false;
      }
      return custom.heading.trim().length > 0 && !isSectionEmpty(custom.entries);
    }
  }
}

/**
 * Resolves all visible, non-empty sections in canonical `document.sectionOrder`
 * using standard ATS-friendly headings for built-in sections and escaped custom headings.
 */
export function resolveRenderableSections(document: ResumeDocument): readonly ResolvedSection[] {
  const hiddenSet = new Set<SectionKey>(document.hiddenSections);
  const resolved: ResolvedSection[] = [];

  for (const key of document.sectionOrder) {
    if (hiddenSet.has(key)) {
      continue;
    }
    if (!hasRenderableSectionContent(document, key)) {
      continue;
    }

    if (key.startsWith('custom:')) {
      const custom = findCustomSection(document, key);
      if (!custom) {
        continue;
      }
      const heading = custom.heading.trim();
      resolved.push({
        key,
        heading,
        escapedHeading: escapeLatexInline(heading),
        customSection: custom,
      });
    } else {
      const strings = getDocumentLanguageStrings(document.layout.language);
      const heading = strings.headings[key as StandardSectionKey];
      resolved.push({
        key,
        heading,
        escapedHeading: escapeLatexInline(heading),
      });
    }
  }

  return resolved;
}

// A body that is only a bullet list (see `sectionLead` in bulletRenderer.ts).
const LIST_FIRST_BODY = /^\{?(?:\\setlength\{[^}]*\}\{[^}]*\})*\\begin\{itemize\}/;
// Headings built as `...\\\\[<gap>]` end a text line; a list right after it would open a blank line.
const TRAILING_LINE_BREAK = /\\\\\[([^\]]+)\]\s*$/;

/**
 * When a bullet list follows a heading that ends in a forced line break, closes the heading
 * paragraph with the same gap instead, so no empty line appears under the heading (QA F-06).
 */
export function closeHeadingBeforeList(heading: string, body: string): string {
  if (!LIST_FIRST_BODY.test(body)) {
    return heading;
  }
  return heading.replace(TRAILING_LINE_BREAK, () => `\\par`);
}

export type SectionBodyRenderer = (section: ResolvedSection, document: ResumeDocument) => string;
export type SectionHeadingRenderer = (escapedHeading: string, section: ResolvedSection) => string;

const DEFAULT_HEADING_RENDERER: SectionHeadingRenderer = (escapedHeading) =>
  `\\section*{${escapedHeading}}`;

/**
 * Renders ordered, visible, non-empty LaTeX sections using the supplied body renderer
 * and optional heading formatter (defaulting to `\section*{<Heading>}`).
 */
export function renderLatexSections(
  document: ResumeDocument,
  renderBody: SectionBodyRenderer,
  renderHeading: SectionHeadingRenderer = DEFAULT_HEADING_RENDERER,
  options: { readonly headingGap?: boolean } = {},
): string {
  const sections = resolveRenderableSections(document);
  const blocks: string[] = [];

  for (const section of sections) {
    const body = renderBody(section, document).trim();
    if (body.length === 0) {
      continue;
    }
    const coloredHeading = applyHeadingColor(section.escapedHeading, document.layout.colors);
    const headingGap = options.headingGap === false ? '' : headingGapLatex(document.layout);
    blocks.push(
      `${closeHeadingBeforeList(renderHeading(coloredHeading, section), body)}\n${headingGap ? `${headingGap}\n` : ''}${body}`,
    );
  }

  return blocks.join('\n\n');
}
