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

export const PROFESSIONAL_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderProfessionalTemplate(document: ResumeDocument): RenderedLatexTemplate {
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
  const contactLine = contactParts.join(' $\\cdot$ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        entrySpacing,
      }),
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.55em}', section.key)}\n{\\large\\bfseries\\scshape ${escapedHeading}}\\\\[-0.3em]\n${formatAccentRule('0.4pt', accent)}\\\\[0.3em]`,
  );

  const headerLines = [
    '\\begin{center}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\LARGE\\bfseries\\scshape ${styledName}}\\\\[0.2em]`] : []),
    ...(contactLine ? [`{\\small ${contactLine}}\\\\[0.3em]`] : []),
    `${formatAccentRule('0.8pt', accent)}\\\\[-0.85em]`,
    formatAccentRule('0.4pt', accent),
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
    templateId: 'professional',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const professionalTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'professional',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Professional',
    description:
      'Executive single-column experience-forward typography with small-caps headings and user-controlled section order.',
    engine: 'pdflatex',
    requiredPackages: PROFESSIONAL_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'Mid-to-senior leadership and experience-forward roles',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: FULL_TEMPLATE_OPTIONS_MANIFEST,
    recommendedSectionOrder: [
      'summary',
      'experience',
      'projects',
      'certifications',
      'skills',
      'education',
      'achievements',
      'languages',
      'publications',
    ],
    syntheticPreview: {
      id: 'professional',
      sampleName: 'ALEX EXAMPLE',
      sampleRole: 'Staff Systems Engineer · Seattle, WA',
      typographyNote: 'Executive small-caps headings with compact density',
      sampleLines: ['EXPERIENCE — Staff Engineer', 'PROJECTS — ResumeForge', 'CERTIFICATIONS'],
    },
    specimenClasses: {
      sheet: 'font-serif text-left',
      name: 'text-sm font-medium tracking-wide text-text',
      role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1 [font-variant-caps:small-caps]',
    },
  },
  render: renderProfessionalTemplate,
};
