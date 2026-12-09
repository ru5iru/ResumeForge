import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { escapeLatexInline } from './escapeLatex';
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
  const paperOption = document.layout.pageSize === 'Letter' ? 'letterpaper' : 'a4paper';
  const fontSizePt = Math.round(document.layout.fontSizePt);
  const marginMm = document.layout.marginMm;

  const fullName = escapeLatexInline(document.contact.fullName.trim() || document.title.trim());
  const contactParts = renderContactLineParts(document);
  const contactLine = contactParts.join(' \\textbar\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) => renderStandardSectionBody(section, doc, { experienceTitleFirst: true }),
    (escapedHeading) => `\\section*{${escapedHeading}}\n\\vspace{-0.4em}\\hrule\\vspace{0.5em}`,
  );

  const headerLines = [
    '\\begin{center}',
    `{\\LARGE\\bfseries ${fullName}}\\\\[0.25em]`,
    ...(contactLine ? [`{\\small ${contactLine}}`] : []),
    '\\end{center}',
  ].join('\n');

  const source = [
    `\\documentclass[${fontSizePt}pt,${paperOption}]{article}`,
    '\\usepackage[T1]{fontenc}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{lmodern}',
    `\\usepackage[margin=${marginMm}mm]{geometry}`,
    '\\usepackage[hidelinks]{hyperref}',
    '\\input{glyphtounicode}',
    '\\pdfgentounicode=1',
    '\\pagestyle{empty}',
    '\\setlength{\\parindent}{0pt}',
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
