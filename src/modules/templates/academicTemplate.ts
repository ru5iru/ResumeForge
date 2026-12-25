import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { formatLatexBulletText } from './bulletRenderer';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { sectionGapLatex } from './spacingOverrides';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const ACADEMIC_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

function renderNumberedPublications(document: ResumeDocument): string {
  const items = document.publications
    .map((item) => formatLatexBulletText(item.text))
    .filter((text) => text.length > 0)
    .map((text) => `  \\item ${text}`);

  if (items.length === 0) {
    return '';
  }

  return `\\begin{enumerate}\n${items.join('\n')}\n\\end{enumerate}`;
}

export function renderAcademicTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    pdfAuthorName: document.contact.fullName,
  });
  const entrySpacing = getBoundedEntrySpacing(
    document.layout.spacing,
    document.layout.spacingOverrides,
  );

  const fullName = escapeLatexInline(document.contact.fullName.trim());
  const accent = document.layout.accent;
  const styledName = applyAccentToLatexText(fullName, accent);
  const contactParts = renderContactLineParts(document);
  const contactLine = contactParts.join(' \\textbar\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) => {
      if (section.key === 'publications') {
        return renderNumberedPublications(doc);
      }
      return renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        educationDegreeFirst: true,
        entrySpacing,
      });
    },
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.6em}', section.key)}\n{\\large\\scshape\\bfseries ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.5pt', accent)}\\\\[0.35em]`,
  );

  const headerLines = [
    '\\begin{flushleft}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\LARGE\\scshape\\bfseries ${styledName}}\\\\[0.3em]`] : []),
    ...(contactLine ? [`{\\small ${contactLine}}\\\\[0.35em]`] : []),
    formatAccentRule('0.8pt', accent),
    '\\end{flushleft}',
  ].join('\n');

  const source = [
    ...preamble,
    '\\begin{document}',
    headerLines,
    ...(sectionsLatex ? ['', sectionsLatex] : []),
    '\\end{document}',
    '',
  ].join('\n');

  return {
    templateId: 'academic',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const academicTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'academic',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Academic',
    description:
      'Education- and publications-friendly single-column CV layout with numbered publications and zero complex tables.',
    engine: 'pdflatex',
    requiredPackages: ACADEMIC_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 4,
    bestFor: 'Research, faculty, and graduate academic CVs',
    typicalLength: '2–4 pages',
    density: 'spacious',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      marginMm: { min: 15, max: 25 },
      note: 'Academic keeps margins at least 15 mm for multi-page CV readability.',
    },
    recommendedSectionOrder: [
      'summary',
      'education',
      'publications',
      'experience',
      'projects',
      'certifications',
      'skills',
      'achievements',
      'languages',
    ],
    syntheticPreview: {
      id: 'academic',
      sampleName: 'Alex Example',
      sampleRole: 'Research Scientist · Seattle, WA',
      typographyNote: 'Degree-first education and numbered publications list',
      sampleLines: ['Education — Ph.D., Computer Science', 'Publications [1] Deterministic TeX'],
    },
    specimenClasses: {
      sheet: 'font-serif text-left',
      name: 'text-sm font-medium text-text',
      role: 'text-xs text-text-secondary border-b border-border pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1 tabular-nums',
    },
  },
  render: renderAcademicTemplate,
};
