import { DEFAULT_TEMPLATE_VERSION } from '../core';
import type { ResumeDocument } from '../core';
import { ACCENT_PALETTE, formatAccentRule } from './accentPalette';
import { escapeLatexInline } from './escapeLatex';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { renderLatexSections } from './sectionRenderer';
import { sectionGapLatex } from './spacingOverrides';
import { renderContactLineParts, renderStandardSectionBody } from './sharedBodyRenderer';
import { FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
import type { RenderedLatexTemplate, ResumeTemplateDefinition } from './templateRegistry';

export const CREATIVE_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
  'color',
] as const;

/** Near-black band used when no accent colour is chosen; every palette accent is darker than 7:1. */
const NEUTRAL_BAND_RGB = '0.100,0.100,0.100';

function bandColourLines(accent: ResumeDocument['layout']['accent']): readonly string[] {
  // color.sty has no \colorlet (that is xcolor), so the band colour is defined from the palette RGB.
  const rgb = ACCENT_PALETTE[accent].rgb;
  const spec = rgb ? rgb.map((channel) => (channel / 255).toFixed(3)).join(',') : NEUTRAL_BAND_RGB;
  return [`\\definecolor{rfband}{rgb}{${spec}}`];
}

/**
 * Creative: a full-width colour band carries the name and contact details in white (contrast is at
 * least 7:1 for every palette accent), section headings get a short accent bar. Sans-serif,
 * single column, text only, no photo.
 */
export function renderCreativeTemplate(document: ResumeDocument): RenderedLatexTemplate {
  const preamble = buildBoundedLatexPreamble(document.layout, {
    sansDefault: true,
    pdfAuthorName: document.contact.fullName,
  });
  const entrySpacing = getBoundedEntrySpacing(
    document.layout.spacing,
    document.layout.spacingOverrides,
  );
  const accent = document.layout.accent;
  const fullName = escapeLatexInline(document.contact.fullName.trim());
  const contactParts = renderContactLineParts(document);
  const gap = sectionGapLatex(document.layout.spacingOverrides, '\\vspace{0.6em}');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) => renderStandardSectionBody(section, doc, { entrySpacing }),
    (escapedHeading) =>
      `${gap}\n\\noindent{\\color{rfband}\\rule{0.45em}{0.95em}}\\ {\\large\\bfseries ${escapedHeading}}\\\\[-0.25em]\n${formatAccentRule('0.4pt', accent)}\\\\[0.2em]`,
  );

  const bandLines = [
    ...(fullName ? [`{\\LARGE\\bfseries ${fullName}}`] : []),
    ...(contactParts.length > 0 ? [`{\\small ${contactParts.join(' \\textbar\\ ')}}`] : []),
  ].join('\\\\[0.3em]\n');

  const header = bandLines
    ? [
        '\\noindent\\begingroup\\setlength{\\fboxsep}{10pt}%',
        '\\colorbox{rfband}{\\parbox{\\dimexpr\\linewidth-2\\fboxsep\\relax}{\\color{white}\\raggedright',
        bandLines,
        '}}\\endgroup\\par',
      ].join('\n')
    : '';

  const source = [
    ...preamble,
    ...(preamble.includes('\\usepackage{color}') ? [] : ['\\usepackage{color}']),
    ...bandColourLines(accent),
    '\\begin{document}',
    ...(header ? [header] : []),
    ...(sectionsLatex ? ['', sectionsLatex] : []),
    // An empty resume has no band and no rows; LaTeX needs some content to emit a page.
    ...(!header && !sectionsLatex ? ['\\mbox{}'] : []),
    '\\end{document}',
    '',
  ].join('\n');

  return {
    templateId: 'creative',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const creativeTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'creative',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Creative',
    description:
      'A bold single-column layout: your name and contact details in white on a full-width colour band, and section headings marked with a short accent bar. Uses your accent colour (near-black when none). No photo, no columns.',
    engine: 'pdflatex',
    requiredPackages: CREATIVE_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'Design, marketing, communications and other roles where a confident look helps',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: FULL_TEMPLATE_OPTIONS_MANIFEST,
    recommendedSectionOrder: [
      'summary',
      'experience',
      'projects',
      'skills',
      'education',
      'achievements',
      'certifications',
      'languages',
      'publications',
    ],
    syntheticPreview: {
      id: 'creative',
      sampleName: 'Alex Example',
      sampleRole: 'Brand Designer | alex@example.invalid',
      typographyNote: 'Colour band header, accent bar before each heading',
      sampleLines: ['▌EXPERIENCE', '▌PROJECTS', '▌SKILLS'],
    },
    specimenClasses: {
      sheet: 'font-sans text-left',
      name: 'text-sm font-semibold text-text bg-surface-muted px-2 py-1',
      role: 'text-xs text-text-secondary pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1 border-l-4 border-border-strong pl-2',
    },
  },
  render: renderCreativeTemplate,
};
