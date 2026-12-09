import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { formatLatexBulletText } from './bulletRenderer';
import { escapeLatexInline } from './escapeLatex';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const ACADEMIC_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

function renderNumberedPublications(document: ResumeDocument): string {
  const items = document.publications
    .map((item) => formatLatexBulletText(item.text))
    .filter((text) => text.length > 0)
    .map((text) => `  \\item ${text}`);

  if (items.length === 0) {
    return '';
  }

  return `\\begin{enumerate}\n${items.join('\n')}\n\\end{enumerate}`;
}

export function renderAcademicTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const paperOption = document.layout.pageSize === 'Letter' ? 'letterpaper' : 'a4paper';
  const fontSizePt = Math.round(document.layout.fontSizePt);
  const marginMm = document.layout.marginMm;

  const fullName = escapeLatexInline(document.contact.fullName.trim() || document.title.trim());
  const contactParts = renderContactLineParts(document);
  const contactLine = contactParts.join(' \\textbar\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) => {
      if (section.key === 'publications') {
        return renderNumberedPublications(doc);
      }
      return renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        educationDegreeFirst: true,
        entrySpacing: '\\medskip',
      });
    },
    (escapedHeading) =>
      `\\vspace{0.5em}\n{\\large\\bfseries ${escapedHeading}}\\\\[-0.35em]\n\\rule{\\linewidth}{0.4pt}\\\\[0.35em]`,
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
    templateId: 'academic',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const academicTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'academic',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Academic',
    description:
      'Education- and publications-friendly single-column CV layout with numbered publications and zero complex tables.',
    engine: 'pdflatex',
    requiredPackages: ACADEMIC_TEMPLATE_PACKAGES,
    singleColumn: true,
  },
  render: renderAcademicTemplate,
};
