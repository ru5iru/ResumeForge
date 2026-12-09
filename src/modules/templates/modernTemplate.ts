import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { escapeLatexInline } from './escapeLatex';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const MODERN_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderModernTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const paperOption = document.layout.pageSize === 'Letter' ? 'letterpaper' : 'a4paper';
  const fontSizePt = Math.round(document.layout.fontSizePt);
  const marginMm = document.layout.marginMm;

  const fullName = escapeLatexInline(document.contact.fullName.trim() || document.title.trim());
  const contactParts = renderContactLineParts(document);
  const contactLine = contactParts.join(' \\textbullet\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        entrySpacing: '\\medskip',
      }),
    (escapedHeading) =>
      `\\vspace{0.6em}\n{\\large\\bfseries\\sffamily ${escapedHeading}}\\\\[-0.35em]\n\\rule{\\linewidth}{0.6pt}\\\\[0.35em]`,
  );

  const headerLines = [
    `{\\Huge\\bfseries\\sffamily ${fullName}}\\\\[0.35em]`,
    ...(contactLine ? [`{\\small\\sffamily ${contactLine}}\\\\[0.4em]`] : []),
    '\\rule{\\linewidth}{1pt}',
  ].join('\n');

  const source = [
    `\\documentclass[${fontSizePt}pt,${paperOption}]{article}`,
    '\\usepackage[T1]{fontenc}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{lmodern}',
    '\\renewcommand{\\familydefault}{\\sfdefault}',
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
  },
  render: renderModernTemplate,
};
