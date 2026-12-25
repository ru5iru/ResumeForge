import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument, SectionKey } from '../core';
import type { ResolvedSection } from './sectionRenderer';
import { applyAccentToLatexText, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { PHOTO_BOX_PREAMBLE, renderPhotoBox } from './photoHeaderTemplate';
import { renderLatexSections, resolveRenderableSections } from './sectionRenderer';
import { sectionGapLatex } from './spacingOverrides';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const PHOTO_SIDEBAR_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
  'graphicx',
] as const;

/** Short, list-like sections live in the narrow left column; everything else in the main column. */
export const PHOTO_SIDEBAR_SECTION_KEYS: readonly SectionKey[] = [
  'skills',
  'languages',
  'certifications',
];

/** Characters that fit on one line of the sidebar at the largest supported text size. */
const SIDEBAR_CHARS_PER_LINE = 24;
/** Lines the sidebar may use on page 1 (the box hangs from the page and cannot split). */
const SIDEBAR_LINE_BUDGET = 30;
const PHOTO_LINES = 8;
const HEADING_LINES = 3;

/** Rough line count of a rendered section body for the narrow sidebar column. */
export function estimateSidebarLines(bodyLatex: string): number {
  const breaks = (bodyLatex.match(/\\item\b|\\\\/g) ?? []).length;
  const text = bodyLatex
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}\\%[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Math.ceil(text.length / SIDEBAR_CHARS_PER_LINE) + breaks;
}

/**
 * Sidebar sections that fit the page-1 budget, in section order. The sidebar is a zero-height box
 * that cannot split across pages, so a long list would run off the bottom of the page. Sections
 * that do not fit (and everything after them) move to the main column, which flows normally.
 */
function pickSidebarSections(
  document: ResumeDocument,
  renderBody: (section: ResolvedSection) => string,
): ReadonlySet<SectionKey> {
  const chosen = new Set<SectionKey>();
  let used = document.photo ? PHOTO_LINES : 0;
  for (const section of resolveRenderableSections(document)) {
    if (!PHOTO_SIDEBAR_SECTION_KEYS.includes(section.key as SectionKey)) {
      continue;
    }
    const body = renderBody(section).trim();
    if (body.length === 0) {
      continue;
    }
    const lines = estimateSidebarLines(body) + HEADING_LINES;
    if (used + lines > SIDEBAR_LINE_BUDGET) {
      break;
    }
    used += lines;
    chosen.add(section.key as SectionKey);
  }
  return chosen;
}

export function renderPhotoSidebarTemplate(document: ResumeDocument): RenderedLatexTemplate {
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

  const heading = (escapedHeading: string, section: { readonly key: SectionKey }) =>
    `${sectionGapLatex(document.layout, '\\vspace{0.55em}', section.key)}\n{\\large\\bfseries\\sffamily ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.5pt', accent)}\\\\[0.3em]`;

  const sidebarKeys = pickSidebarSections(document, (section) =>
    renderStandardSectionBody(section, document, { entrySpacing }),
  );
  const renderColumn = (sidebar: boolean) =>
    renderLatexSections(
      document,
      (section, doc) =>
        sidebarKeys.has(section.key as SectionKey) === sidebar
          ? renderStandardSectionBody(section, doc, { entrySpacing })
          : '',
      heading,
    );
  const sidebarSections = renderColumn(true);
  const mainSections = renderColumn(false);

  const sidebarBlocks = [
    ...(photo
      ? [
          `\\begin{center}\n${renderPhotoBox(document.layout.photoShape ?? 'circle')}\n\\end{center}`,
        ]
      : []),
    ...(sidebarSections ? [sidebarSections] : []),
  ];

  // Name and contact lines span the page and come first, so extraction reads them before either
  // column. The main column comes next in the source and the sidebar last (it is moved back to
  // the left edge below), so a reader or parser sees summary and experience before the lists.
  const nameBlock = [
    '\\begin{flushleft}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\LARGE\\bfseries\\sffamily ${styledName}}\\\\[0.3em]`] : []),
    ...(contactParts.length > 0
      ? [`{\\small\\sffamily ${contactParts.join(' \\textbar\\ ')}}\\\\[0.3em]`]
      : []),
    formatAccentRule('0.7pt', accent),
    '\\end{flushleft}',
  ].join('\n');

  // The sidebar is typeset into a box and stamped onto page 1 at shipout, at the left margin just
  // below the name block. It is therefore written to the PDF after the page's flowing text, so
  // extraction and reading order see the main column (summary, experience) before the sidebar
  // lists. The main column is an ordinary list with a left margin, so it breaks across pages like
  // normal text (a minipage cannot split across pages and silently lost content on long resumes).
  const columns = [
    '\\setbox\\rfsidebox\\vbox{\\hsize=\\rfsidew\\linewidth=\\rfsidew\\raggedright\\sloppy',
    sidebarBlocks.join('\n\n'),
    '}',
    '\\begin{list}{}{\\setlength{\\leftmargin}{\\rfmainoff}\\setlength{\\rightmargin}{0pt}\\setlength{\\listparindent}{0pt}\\setlength{\\itemindent}{0pt}\\setlength{\\labelwidth}{0pt}\\setlength{\\labelsep}{0pt}\\setlength{\\topsep}{0pt}\\setlength{\\partopsep}{0pt}\\setlength{\\parsep}{0pt}\\setlength{\\itemsep}{0pt}}',
    '\\item[]\\setlength{\\emergencystretch}{3em}',
    mainSections,
    '\\end{list}',
  ].join('\n');

  const stamp = [
    '\\setlength{\\rfsidew}{0.30\\linewidth}',
    '\\setlength{\\rfmainoff}{0.34\\linewidth}',
    '\\setbox\\rfnamebox\\vbox{\\hsize=\\linewidth',
    nameBlock,
    '}',
    '\\setlength{\\rfsidey}{\\dimexpr\\ht\\rfnamebox+\\dp\\rfnamebox\\relax}',
    '\\AddToHook{shipout/foreground}{\\ifnum\\value{page}=1 \\put(0,0){\\vbox to 0pt{\\kern\\dimexpr1in+\\voffset+\\topmargin+\\headheight+\\headsep+\\rfsidey\\relax\\hbox{\\kern\\dimexpr1in+\\hoffset+\\oddsidemargin\\relax\\box\\rfsidebox}\\vss}}\\fi}',
  ].join('\n');

  const source = [
    ...preamble,
    ...(photo ? ['\\usepackage{graphicx}', PHOTO_BOX_PREAMBLE] : []),
    '\\newlength{\\rfsidew}\\newlength{\\rfmainoff}\\newlength{\\rfsidey}\\newbox\\rfsidebox\\newbox\\rfnamebox',
    '\\begin{document}',
    stamp,
    '\\unvbox\\rfnamebox',
    '',
    columns,
    '\\end{document}',
    '',
  ].join('\n');

  return {
    templateId: 'photoSidebar',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const photoSidebarTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'photoSidebar',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Photo sidebar',
    description:
      'Two-column layout: a left sidebar with your headshot, skills, languages and certifications (name and contact run across the top), and a wider main column for your experience. Two columns can read less reliably in some applicant tracking systems.',
    engine: 'pdflatex',
    requiredPackages: PHOTO_SIDEBAR_TEMPLATE_PACKAGES,
    singleColumn: false,
    supportsPhoto: true,
    recommendedMaxPages: 2,
    bestFor: 'Direct applications and regions where a photo CV with a sidebar is customary',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      fontSizePt: { min: 10, max: 11 },
      marginMm: { min: 14, max: 22 },
      note: 'Photo sidebar supports 10–11 pt text and 14–22 mm margins so both columns keep a readable width.',
    },
    recommendedSectionOrder: [
      'summary',
      'experience',
      'education',
      'projects',
      'skills',
      'languages',
      'certifications',
      'achievements',
      'publications',
    ],
    defaultLayout: {
      fontSizePt: 10,
      marginMm: 16,
      spacing: 'normal',
    },
    syntheticPreview: {
      id: 'photoSidebar',
      sampleName: 'Alex Example',
      sampleRole: 'Product Designer | alex@example.invalid',
      typographyNote:
        'Left sidebar with photo, contact, skills and languages; main column on the right',
      sampleLines: [
        'Sidebar — photo, contact, SKILLS, LANGUAGES',
        'Main — SUMMARY, EXPERIENCE, EDUCATION',
        'Two columns (10 pt)',
      ],
    },
    specimenClasses: {
      sheet: 'font-sans text-left',
      name: 'text-sm font-semibold text-text',
      role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1',
    },
  },
  render: renderPhotoSidebarTemplate,
};
