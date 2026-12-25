import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { renderLatexSections } from './sectionRenderer';
import { sectionGapLatex } from './spacingOverrides';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const EXECUTIVE_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

/**
 * Executive: a restrained serif layout for senior roles. A left-aligned name over an italic contact
 * line, a heavy-and-hairline rule pair, and bold section headings that run into a thin rule on
 * the same line. Single column, text only, no photo.
 */
export function renderExecutiveTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    pdfAuthorName: document.contact.fullName,
  });
  const entrySpacing = getBoundedEntrySpacing(
    document.layout.spacing,
    document.layout.spacingOverrides,
  );
  const accent = document.layout.accent;
  const fullName = escapeLatexInline(document.contact.fullName.trim());
  const styledName = applyAccentToLatexText(fullName, accent);
  const contactLine = renderContactLineParts(document).join(' \\textbar\\ ');
  const gap = sectionGapLatex(document.layout.spacingOverrides, '\\vspace{0.7em}');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, { experienceTitleFirst: true, entrySpacing }),
    (escapedHeading) =>
      `${gap}\n\\noindent{\\bfseries\\large ${escapedHeading}}\\ ${accent === 'none' ? '\\hrulefill' : '{\\color{rfaccent}\\hrulefill}'}\\par\\vspace{0.3em}`,
  );

  const headerLines = [
    '\\begin{flushleft}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\Huge\\bfseries ${styledName}}\\\\[0.35em]`] : []),
    ...(contactLine ? [`{\\small\\itshape ${contactLine}}\\\\[0.4em]`] : []),
    `${formatAccentRule('1.2pt', accent)}\\\\[-0.9em]`,
    formatAccentRule('0.3pt', accent),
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
    templateId: 'executive',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const executiveTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'executive',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Executive',
    description:
      'A restrained serif single-column layout for senior roles: large left-aligned name, a heavy and hairline rule, and bold section headings that run into a thin line. No photo.',
    engine: 'pdflatex',
    requiredPackages: EXECUTIVE_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'Senior leadership, director and board-level applications',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: FULL_TEMPLATE_OPTIONS_MANIFEST,
    recommendedSectionOrder: [
      'summary',
      'experience',
      'education',
      'certifications',
      'skills',
      'projects',
      'achievements',
      'languages',
      'publications',
    ],
    syntheticPreview: {
      id: 'executive',
      sampleName: 'Alex Example',
      sampleRole: 'Chief Technology Officer | Seattle, WA',
      typographyNote: 'Serif name, heavy rule, bold headings with a hairline',
      sampleLines: ['Experience ————————', 'Education ————————', 'Certifications ————'],
    },
    specimenClasses: {
      sheet: 'font-serif text-left',
      name: 'text-base font-bold text-text',
      role: 'text-xs italic text-text-secondary border-b-2 border-border-strong pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1 font-semibold',
    },
  },
  render: renderExecutiveTemplate,
};
