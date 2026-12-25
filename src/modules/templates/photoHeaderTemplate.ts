import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { PhotoShape, ResumeDocument } from '../core';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { sectionGapLatex } from './spacingOverrides';
import { renderLatexSections } from './sectionRenderer';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const PHOTO_HEADER_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
  'graphicx',
] as const;

/** Photo box size in big points (about 28 mm). A fixed size keeps the clip path exact. */
export const PHOTO_BP = 80;
const PHOTO_GAP_BP = 14;

/** Bezier circle through the four edge midpoints of a PHOTO_BP square (kappa 0.5523). */
function circleClipPath(): string {
  const r = PHOTO_BP / 2;
  const k = Number((r * 0.5523).toFixed(2));
  const far = PHOTO_BP;
  const near = Number((r + k).toFixed(2));
  const low = Number((r - k).toFixed(2));
  return [
    `${far} ${r} m`,
    `${far} ${near} ${near} ${far} ${r} ${far} c`,
    `${low} ${far} 0 ${near} 0 ${r} c`,
    `0 ${low} ${low} 0 ${r} 0 c`,
    `${near} 0 ${far} ${low} ${far} ${r} c`,
    'W n',
  ].join(' ');
}

/**
 * The photo as a box exactly PHOTO_BP wide and high, clipped to a circle when asked.
 *
 * The circle clip is drawn inside a PDF form XObject (`\\pdfxform`). A bare `\\pdfliteral` clip on the
 * page makes pdfTeX lose track of its translation and shifts everything after it (found while
 * building RF-316), whereas a form keeps the clip and its coordinate changes in their own stream.
 * Needs `\\newbox\\rfphotobox` in the preamble (see `PHOTO_BOX_PREAMBLE`).
 */
export function renderPhotoBox(shape: PhotoShape): string {
  const image = `\\includegraphics[width=${PHOTO_BP}bp,height=${PHOTO_BP}bp]{photo.jpg}`;
  if (shape === 'square') {
    return `\\mbox{${image}}`;
  }
  return `\\setbox\\rfphotobox\\hbox{\\pdfliteral{q ${circleClipPath()}}${image}\\pdfliteral{Q}}\\pdfxform\\rfphotobox\\pdfrefxform\\pdflastxform`;
}

export const PHOTO_BOX_PREAMBLE = '\\newbox\\rfphotobox';

export function renderPhotoHeaderTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    sansDefault: true,
    pdfAuthorName: document.contact.fullName,
  });
  const entrySpacing = getBoundedEntrySpacing(
    document.layout.spacing,
    document.layout.spacingOverrides,
  );
  const photo = document.photo;

  const fullName = escapeLatexInline(document.contact.fullName.trim());
  const accent = document.layout.accent;
  const styledName = applyAccentToLatexText(fullName, accent);
  const contactParts = renderContactLineParts(document);

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) => renderStandardSectionBody(section, doc, { entrySpacing }),
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.55em}', section.key)}\n{\\large\\bfseries\\sffamily ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.5pt', accent)}\\\\[0.3em]`,
  );

  // The name and contact lines come first in the source so text extraction reads them before
  // anything else; the photo carries no text.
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
        '',
        '\\vspace{0.4em}',
        formatAccentRule('0.7pt', accent),
      ].join('\n')
    : [
        '\\begin{flushleft}',
        identityLines,
        formatAccentRule('0.7pt', accent),
        '\\end{flushleft}',
      ].join('\n');

  const source = [
    ...preamble,
    ...(photo ? ['\\usepackage{graphicx}', PHOTO_BOX_PREAMBLE] : []),
    '\\begin{document}',
    headerLines,
    ...(sectionsLatex ? ['', sectionsLatex] : []),
    '\\end{document}',
    '',
  ].join('\n');

  return {
    templateId: 'photoHeader',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const photoHeaderTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'photoHeader',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Photo header',
    description:
      'Single-column layout with an optional round or square headshot beside your name and contact details. Without a photo it matches a clean sans header.',
    engine: 'pdflatex',
    requiredPackages: PHOTO_HEADER_TEMPLATE_PACKAGES,
    singleColumn: true,
    supportsPhoto: true,
    recommendedMaxPages: 2,
    bestFor: 'Roles and regions where a headshot is expected',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      fontSizePt: { min: 10, max: 11.5 },
      marginMm: { min: 14, max: 24 },
      note: 'Photo header supports 10–11.5 pt text and 14–24 mm margins so the photo and name stay balanced.',
    },
    recommendedSectionOrder: [
      'summary',
      'experience',
      'education',
      'skills',
      'projects',
      'certifications',
      'languages',
      'achievements',
      'publications',
    ],
    defaultLayout: {
      fontSizePt: 10.5,
      marginMm: 18,
      spacing: 'normal',
    },
    syntheticPreview: {
      id: 'photoHeader',
      sampleName: 'Alex Example',
      sampleRole: 'Product Designer | alex@example.invalid',
      typographyNote: 'Headshot beside the name with a sans header and ruled section headings',
      sampleLines: [
        'Name and contact lines beside a round photo',
        'EXPERIENCE — Senior Designer, Example Studio',
        'EDUCATION — BA Design, Example University',
      ],
    },
    specimenClasses: {
      sheet: 'font-sans text-left',
      name: 'text-sm font-semibold text-text',
      role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1',
    },
  },
  render: renderPhotoHeaderTemplate,
};
