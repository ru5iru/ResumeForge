import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const COMPACT_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderCompactTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    pdfAuthorName: document.contact.fullName,
  });
  const entrySpacing =
    document.layout.spacing === 'compact'
      ? '\\vspace{3pt}'
      : getBoundedEntrySpacing(document.layout.spacing);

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
        inlineDates: true,
        tightLists: true,
        entrySpacing,
      }),
    (escapedHeading) =>
      `\\vspace{0.4em}\n{\\fontsize{10.5pt}{12.5pt}\\selectfont\\scshape\\bfseries ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.4pt', accent)}\\\\[0.2em]`,
  );

  const headerLines = [
    '\\begin{flushleft}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName
      ? [`{\\fontsize{16pt}{19pt}\\selectfont\\bfseries ${styledName}}\\\\[0.2em]`]
      : []),
    ...(contactLine ? [`{\\small ${contactLine}}\\\\[0.25em]`] : []),
    formatAccentRule('0.5pt', accent),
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
    templateId: 'compact',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const compactTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'compact',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Compact',
    description:
      'Dense single-column one-page layout with left-aligned header, inline right-aligned dates, and tight bullet lists.',
    engine: 'pdflatex',
    requiredPackages: COMPACT_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'Experienced candidates fitting dense history onto one page',
    typicalLength: '1 page',
    density: 'compact',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      fontSizePt: { min: 10, max: 11 },
      marginMm: { min: 12, max: 20 },
      spacings: ['compact', 'normal'],
      note: 'Compact caps font size at 11 pt, margins at 20 mm, and uses compact or normal spacing.',
    },
    recommendedSectionOrder: [
      'summary',
      'experience',
      'skills',
      'education',
      'projects',
      'certifications',
      'achievements',
      'languages',
      'publications',
    ],
    defaultLayout: {
      fontSizePt: 10,
      marginMm: 14,
      spacing: 'compact',
    },
    syntheticPreview: {
      id: 'compact',
      sampleName: 'Alex Example',
      sampleRole: 'Staff Systems Engineer | Seattle, WA',
      typographyNote: 'Left-aligned header with inline dates and tight lists (10 pt, 14 mm)',
      sampleLines: [
        'SUMMARY',
        'EXPERIENCE — Staff Engineer (Seattle, WA)  2022–Present',
        'SKILLS — TypeScript, WebAssembly, LaTeX',
      ],
    },
    specimenClasses: {
      sheet: 'font-serif text-left',
      name: 'text-sm font-semibold text-text tracking-tight',
      role: 'text-xs text-text-secondary border-b border-border pb-1.5 mb-1.5',
      list: 'text-xs text-text-secondary space-y-0.5',
    },
  },
  render: renderCompactTemplate,
};
