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

export const MODERN_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderModernTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    sansDefault: true,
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
  const contactLine = contactParts.join(' \\textbullet\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        entrySpacing,
      }),
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.6em}', section.key)}\n{\\large\\bfseries\\sffamily ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.6pt', accent)}\\\\[0.35em]`,
  );

  const headerLines = [
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\Huge\\bfseries\\sffamily ${styledName}}\\\\[0.35em]`] : []),
    ...(contactLine ? [`{\\small\\sffamily ${contactLine}}\\\\[0.4em]`] : []),
    formatAccentRule('1pt', accent),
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
    templateId: 'modern',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const modernTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'modern',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Modern',
    description:
      'Clean single-column sans-serif layout with left-aligned header and full-width rules.',
    engine: 'pdflatex',
    requiredPackages: MODERN_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'Product, design, and contemporary tech roles',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: FULL_TEMPLATE_OPTIONS_MANIFEST,
    recommendedSectionOrder: [
      'summary',
      'experience',
      'skills',
      'projects',
      'education',
      'certifications',
      'achievements',
      'languages',
      'publications',
    ],
    syntheticPreview: {
      id: 'modern',
      sampleName: 'Alex Example',
      sampleRole: 'Staff Systems Engineer • Seattle, WA',
      typographyNote: 'Left-aligned sans-serif header with crisp full-width dividers',
      sampleLines: ['Summary', 'Experience — Northstar Systems', 'Skills — TypeScript, C++, .NET'],
    },
    specimenClasses: {
      sheet: 'font-sans text-left',
      name: 'text-sm font-medium text-accent',
      role: 'text-xs text-text-secondary border-b border-accent/35 pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1',
    },
  },
  render: renderModernTemplate,
};
