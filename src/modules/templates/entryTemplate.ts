import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { sectionGapLatex } from './spacingOverrides';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const ENTRY_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderEntryTemplate(document: ResumeDocument): RenderedLatexTemplate {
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
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        educationDegreeFirst: true,
        educationGradeOnHeading: true,
        entrySpacing,
      }),
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.55em}', section.key)}\n{\\large\\scshape\\bfseries ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.5pt', accent)}\\\\[0.3em]`,
  );

  const headerLines = [
    '\\begin{center}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName
      ? [`{\\fontsize{18pt}{21pt}\\selectfont\\scshape ${styledName}}\\\\[0.3em]`]
      : []),
    ...(contactLine ? [`{\\small ${contactLine}}\\\\[0.35em]`] : []),
    formatAccentRule('0.6pt', accent),
    '\\end{center}',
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
    templateId: 'entry',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const entryTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'entry',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Entry-level',
    description:
      'Education- and projects-forward single-column layout for students, new graduates, and career changers targeting one page.',
    engine: 'pdflatex',
    requiredPackages: ENTRY_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 1,
    bestFor: 'Students, new graduates, and career changers (under 2 years experience)',
    typicalLength: '1 page',
    density: 'balanced',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      marginMm: { min: 14, max: 25 },
      spacings: ['compact', 'normal'],
      note: 'Entry-level targets one page with 14–25 mm margins and compact or normal spacing.',
    },
    recommendedSectionOrder: [
      'education',
      'projects',
      'experience',
      'skills',
      'achievements',
      'certifications',
      'languages',
      'summary',
      'publications',
    ],
    defaultLayout: {
      fontSizePt: 11,
      marginMm: 18,
      spacing: 'normal',
    },
    syntheticPreview: {
      id: 'entry',
      sampleName: 'ALEX EXAMPLE',
      sampleRole: 'Computer Science Graduate | Seattle, WA',
      typographyNote: 'Centred small-caps header, grade on education heading, 1-page guidance',
      sampleLines: [
        'EDUCATION — B.Sc., Computer Science (Grade: 3.9 / 4.0)',
        'PROJECTS — ResumeForge',
        'EXPERIENCE — Software Engineering Intern',
      ],
    },
    specimenClasses: {
      sheet: 'font-serif text-center',
      name: 'text-sm font-medium text-text [font-variant-caps:small-caps]',
      role: 'text-xs text-text-secondary border-b border-border pb-2 mb-2',
      list: 'text-left text-xs text-text-secondary space-y-1',
    },
  },
  render: renderEntryTemplate,
};
