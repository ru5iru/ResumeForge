import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { applyAccentToLatexText, formatClassicAccentHrule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { sectionGapLatex } from './spacingOverrides';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const CLASSIC_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderClassicTemplate(document: ResumeDocument): RenderedLatexTemplate {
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
        entrySpacing,
      }),
    (escapedHeading, section) =>
      document.layout.spacingOverrides?.sectionGapPt === undefined
        ? `\\section*{${escapedHeading}}\n\\vspace{-0.4em}${formatClassicAccentHrule(accent)}\\vspace{0.5em}`
        : // LaTeX `\\section*` takes max(previous glue, its own skip), so a smaller override cannot shrink
          // it. An explicit gap plus a heading set in the same face (`\\Large\\bfseries`) is used instead.
          `${sectionGapLatex(document.layout, '', section.key)}\n{\\normalfont\\Large\\bfseries ${escapedHeading}\\par}\\nopagebreak\\vspace{2.3ex}\n\\vspace{-0.4em}${formatClassicAccentHrule(accent)}\\vspace{0.5em}`,
  );

  const headerLines = [
    '\\begin{center}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\LARGE\\bfseries ${styledName}}\\\\[0.25em]`] : []),
    ...(contactLine ? [`{\\small ${contactLine}}`] : []),
    '\\end{center}',
  ].join('\n');
  // An empty center environment does not compile; keep a page to typeset.
  const header = fullName || contactLine ? headerLines : '\\mbox{}';

  const source = [
    ...preamble,
    '\\begin{document}',
    header,
    ...(sectionsLatex ? ['', sectionsLatex] : []),
    '\\end{document}',
    '',
  ].join('\n');

  return {
    templateId: 'classic',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const classicTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'classic',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Classic',
    description: 'Traditional single-column serif resume with clean horizontal section rules.',
    engine: 'pdflatex',
    requiredPackages: CLASSIC_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'General professional roles and traditional industries',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: FULL_TEMPLATE_OPTIONS_MANIFEST,
    recommendedSectionOrder: [
      'summary',
      'experience',
      'education',
      'skills',
      'projects',
      'certifications',
      'achievements',
      'languages',
      'publications',
    ],
    syntheticPreview: {
      id: 'classic',
      sampleName: 'Alex Example',
      sampleRole: 'Staff Systems Engineer · Seattle, WA',
      typographyNote: 'Centered serif header with clean horizontal rules',
      sampleLines: [
        'SUMMARY',
        'EXPERIENCE — Northstar Systems (2022–Present)',
        'EDUCATION — B.Sc.',
      ],
    },
    specimenClasses: {
      sheet: 'font-serif text-center',
      name: 'text-sm font-medium text-text tracking-normal',
      role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
      list: 'text-left text-xs text-text-secondary space-y-1',
    },
  },
  render: renderClassicTemplate,
};
