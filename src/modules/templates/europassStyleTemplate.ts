import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { PHOTO_BOX_PREAMBLE, PHOTO_BP, renderPhotoBox } from './photoHeaderTemplate';
import { renderLatexSections } from './sectionRenderer';
import { sectionGapLatex } from './spacingOverrides';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const EUROPASS_STYLE_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
  'graphicx',
] as const;

const PHOTO_GAP_BP = 14;

/**
 * Each section is a row: a bold label in a narrow left column and the section content to its right.
 * The label is the first thing written for the row, so text extraction reads heading then body, and
 * a row is an ordinary list item that breaks across pages (a tabular or minipage row cannot).
 */
function openLabelledRow(escapedHeading: string): string {
  return [
    '\\begin{list}{}{\\setlength{\\leftmargin}{\\rfeulab}\\setlength{\\rightmargin}{0pt}\\setlength{\\labelwidth}{\\leftmargin}\\setlength{\\labelsep}{0pt}\\setlength{\\itemindent}{0pt}\\setlength{\\listparindent}{0pt}\\setlength{\\topsep}{0pt}\\setlength{\\partopsep}{0pt}\\setlength{\\parsep}{0pt}\\setlength{\\itemsep}{0pt}\\renewcommand{\\makelabel}[1]{\\parbox[t]{\\dimexpr\\labelwidth-0.9em\\relax}{\\raggedright\\sloppy #1}}}',
    `\\item[{\\bfseries\\sffamily\\small ${escapedHeading}}]\\setlength{\\emergencystretch}{3em}\\exhyphenpenalty=10000\\relax`,
  ].join('\n');
}

export function renderEuropassStyleTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    sansDefault: true,
    pdfAuthorName: document.contact.fullName,
  });
  const entrySpacing = getBoundedEntrySpacing(
    document.layout.spacing,
    document.layout.spacingOverrides,
  );
  const photo = document.photo;
  const accent = document.layout.accent;

  const fullName = escapeLatexInline(document.contact.fullName.trim());
  const styledName = applyAccentToLatexText(fullName, accent);
  const contactParts = renderContactLineParts(document);

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) => `${renderStandardSectionBody(section, doc, { entrySpacing })}\n\\end{list}`,
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.55em}', section.key)}\n${formatAccentRule('0.4pt', accent)}\\par\\vspace{0.4em}\n${openLabelledRow(escapedHeading)}`,
    // The label sits beside the content, so there is no heading-to-content gap to widen.
    { headingGap: false },
  );

  const identityLines = [
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\LARGE\\bfseries\\sffamily ${styledName}}`] : []),
    ...contactParts.map((part) => `{\\small\\sffamily ${part}}`),
  ].join('\\\\[0.2em]\n');

  const headerLines = photo
    ? [
        `\\noindent\\begin{minipage}[c]{\\dimexpr\\linewidth-${PHOTO_BP + PHOTO_GAP_BP}bp\\relax}`,
        '\\raggedright',
        identityLines,
        '\\end{minipage}\\hfill',
        `\\begin{minipage}[c]{${PHOTO_BP}bp}`,
        renderPhotoBox(document.layout.photoShape ?? 'circle'),
        '\\end{minipage}',
      ].join('\n')
    : ['\\begin{flushleft}', identityLines, '\\end{flushleft}'].join('\n');

  const source = [
    ...preamble,
    ...(photo ? ['\\usepackage{graphicx}', PHOTO_BOX_PREAMBLE] : []),
    '\\newlength{\\rfeulab}',
    '\\begin{document}',
    '\\setlength{\\rfeulab}{0.27\\linewidth}',
    headerLines,
    ...(sectionsLatex ? ['', sectionsLatex] : []),
    '\\end{document}',
    '',
  ].join('\n');

  return {
    templateId: 'europassStyle',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const europassStyleTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'europassStyle',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Europass-style CV',
    description:
      'A structured CV in the style common in Europe and Asia: your name and details beside an optional headshot, then each section as a row with a bold label on the left and the content on the right. Not an official Europass document. Side-by-side labels can read less reliably in some applicant tracking systems.',
    engine: 'pdflatex',
    requiredPackages: EUROPASS_STYLE_TEMPLATE_PACKAGES,
    singleColumn: false,
    supportsPhoto: true,
    recommendedMaxPages: 2,
    bestFor:
      'Applications in Europe and Asia, where a structured CV with an optional photo is customary',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      fontSizePt: { min: 10, max: 11 },
      marginMm: { min: 14, max: 22 },
      note: 'Europass-style supports 10–11 pt text and 14–22 mm margins so the label column and content keep a readable width.',
    },
    recommendedSectionOrder: [
      'summary',
      'experience',
      'education',
      'skills',
      'languages',
      'certifications',
      'projects',
      'achievements',
      'publications',
    ],
    defaultLayout: {
      fontSizePt: 10,
      marginMm: 16,
      spacing: 'normal',
    },
    syntheticPreview: {
      id: 'europassStyle',
      sampleName: 'Alex Example',
      sampleRole: 'Product Designer | alex@example.invalid',
      typographyNote: 'Bold section labels in a left column, content on the right, optional photo',
      sampleLines: [
        'Header — name, contact, optional photo',
        'Rows — WORK EXPERIENCE, EDUCATION, LANGUAGES',
        'Label column and content (10 pt)',
      ],
    },
    specimenClasses: {
      sheet: 'font-sans text-left',
      name: 'text-sm font-semibold text-text',
      role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1',
    },
  },
  render: renderEuropassStyleTemplate,
};
