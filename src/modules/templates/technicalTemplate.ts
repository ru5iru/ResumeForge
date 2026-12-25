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

export const TECHNICAL_TEMPLATE_PACKAGES = [
  'fontenc',
  'inputenc',
  'lmodern',
  'geometry',
  'hyperref',
] as const;

export function renderTechnicalTemplate(document: ResumeDocument): RenderedLatexTemplate {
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
  const contactParts = renderContactLineParts(document, { visibleLinkUrls: true });
  const contactLine = contactParts.join(' \\textbar\\ ');

  const sectionsLatex = renderLatexSections(
    document,
    (section, doc) =>
      renderStandardSectionBody(section, doc, {
        experienceTitleFirst: true,
        typewriterTech: true,
        visibleLinkUrls: true,
        entrySpacing,
      }),
    (escapedHeading, section) =>
      `${sectionGapLatex(document.layout, '\\vspace{0.55em}', section.key)}\n{\\large\\bfseries\\sffamily ${escapedHeading}}\\\\[-0.35em]\n${formatAccentRule('0.5pt', accent)}\\\\[0.3em]`,
  );

  const headerLines = [
    '\\begin{flushleft}',
    // The resume title is private; a blank name prints nothing (RF-247).
    ...(styledName ? [`{\\LARGE\\bfseries\\sffamily ${styledName}}\\\\[0.25em]`] : []),
    ...(contactLine ? [`{\\small\\sffamily ${contactLine}}\\\\[0.35em]`] : []),
    formatAccentRule('0.7pt', accent),
    '\\end{flushleft}',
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
    templateId: 'technical',
    templateVersion: DEFAULT_TEMPLATE_VERSION,
    engine: 'pdflatex',
    source,
  };
}

export const technicalTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'technical',
    version: DEFAULT_TEMPLATE_VERSION,
    name: 'Technical',
    description:
      'Skills-first engineering layout with bold sans headings, visible profile/project URLs, and typewriter technology lines.',
    engine: 'pdflatex',
    requiredPackages: TECHNICAL_TEMPLATE_PACKAGES,
    singleColumn: true,
    recommendedMaxPages: 2,
    bestFor: 'Software, data, and infrastructure engineering roles',
    typicalLength: '1–2 pages',
    density: 'balanced',
    supportedOptions: {
      ...FULL_TEMPLATE_OPTIONS_MANIFEST,
      fontSizePt: { min: 10, max: 11.5 },
      marginMm: { min: 12, max: 22 },
      note: 'Technical supports 10–11.5 pt text and 12–22 mm margins to keep skill lines balanced.',
    },
    recommendedSectionOrder: [
      'summary',
      'skills',
      'experience',
      'projects',
      'education',
      'certifications',
      'achievements',
      'languages',
      'publications',
    ],
    defaultLayout: {
      fontSizePt: 10.5,
      marginMm: 16,
      spacing: 'normal',
    },
    syntheticPreview: {
      id: 'technical',
      sampleName: 'Alex Example',
      sampleRole: 'Staff Systems Engineer | https://example.invalid/alex',
      typographyNote: 'Bold sans headings with visible URLs and typewriter tech stack (10.5 pt)',
      sampleLines: [
        'SKILLS — Languages: TypeScript, C++, Rust, Python',
        'PROJECTS — ResumeForge (https://example.invalid/rf)',
        'Technologies: TypeScript, WebAssembly, LaTeX',
      ],
    },
    specimenClasses: {
      sheet: 'font-sans text-left',
      name: 'text-sm font-semibold text-text',
      role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
      list: 'text-xs text-text-secondary space-y-1 font-mono',
    },
  },
  render: renderTechnicalTemplate,
};
