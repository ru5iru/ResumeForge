import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { escapeLatexInline } from './escapeLatex';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const PROFESSIONAL_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderProfessionalTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const paperOption = document.layout.pageSize === 'Letter' ? 'letterpaper' : 'a4paper';
  const fontSizePt = Math.round(document.layout.fontSizePt);
  const marginMm = document.layout.marginMm;

  const fullName = escapeLatexInline(document.contact.fullName.trim() || document.title.trim());
  const contactParts = renderContactLineParts(document);
  const contactLine = contactParts.join(' $\\cdot$ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        entrySpacing: '\\smallskip',
      }),
    (escapedHeading) =>
      `\\vspace{0.55em}\n{\\large\\bfseries\\scshape ${escapedHeading}}\\\\[-0.3em]\n\\rule{\\linewidth}{0.4pt}\\\\[0.3em]`,
  );

  const headerLines = [
    '\\begin{center}',
    `{\\LARGE\\bfseries\\scshape ${fullName}}\\\\[0.2em]`,
    ...(contactLine ? [`{\\small ${contactLine}}\\\\[0.3em]`] : []),
    '\\rule{\\linewidth}{0.8pt}\\\\[-0.85em]',
    '\\rule{\\linewidth}{0.4pt}',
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
  },
  render: renderProfessionalTemplate,
};
