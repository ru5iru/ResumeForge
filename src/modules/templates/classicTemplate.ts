import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const CLASSIC_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderClassicTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout);
  const entrySpacing = getBoundedEntrySpacing(document.layout.spacing);

  const fullName = escapeLatexInline(document.contact.fullName.trim() || document.title.trim());
  const contactParts = renderContactLineParts(document);
  const contactLine = contactParts.join(' \\textbar\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        entrySpacing,
      }),
    (escapedHeading) => `\\section*{${escapedHeading}}\n\\vspace{-0.4em}\\hrule\\vspace{0.5em}`,
  );

  const headerLines = [
    '\\begin{center}',
    `{\\LARGE\\bfseries ${fullName}}\\\\[0.25em]`,
    ...(contactLine ? [`{\\small ${contactLine}}`] : []),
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
  },
  render: renderClassicTemplate,
};
