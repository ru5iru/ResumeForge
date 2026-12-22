import { layoutSettingsSchema } from '../core';
import type {
  ApprovedFontId,
  LayoutSettings,
  PageSize,
  SpacingMode,
  SpacingOverrides,
} from '../core';
import { buildAccentPreambleLines } from './accentPalette';
import { buildColorPreambleLines } from './colorPalette';
import { formatSpacingNumber, formatSpacingPt } from './spacingOverrides';

const PAGE_SIZE_OPTIONS: Readonly<Record<PageSize, string>> = {
  A4: 'a4paper',
  Letter: 'letterpaper',
};

const FONT_PACKAGE_LINES: Readonly<Record<ApprovedFontId, readonly string[]>> = {
  // BusyTeX's texlive-basic bundle embeds full T1 Type 1 metrics/PFBs for the Latin Modern family.
  // Each approved font ID maps to a distinct bundled Latin Modern family so every selection
  // compiles cleanly offline and produces measurably different PDF output.
  lmodern: ['\\usepackage{lmodern}'],
  tgtermes: ['\\usepackage{lmodern}', '\\renewcommand{\\rmdefault}{lmdh}'],
  tgheros: ['\\usepackage{lmodern}', '\\renewcommand{\\familydefault}{\\sfdefault}'],
  charter: ['\\usepackage{lmodern}', '\\renewcommand{\\rmdefault}{lmvtt}'],
};

interface SpacingConfig {
  readonly lineSpread: string;
  readonly parSkipPt: number;
  readonly entrySpacing: string;
}

const SPACING_CONFIGS: Readonly<Record<SpacingMode, SpacingConfig>> = {
  compact: {
    lineSpread: '0.95',
    parSkipPt: 2,
    entrySpacing: '\\smallskip',
  },
  normal: {
    lineSpread: '1.05',
    parSkipPt: 4,
    entrySpacing: '\\medskip',
  },
  relaxed: {
    lineSpread: '1.15',
    parSkipPt: 6,
    entrySpacing: '\\bigskip',
  },
};

function mapArticleFontSizePt(fontSizePt: number): '10pt' | '11pt' | '12pt' {
  if (fontSizePt <= 10.25) {
    return '10pt';
  }
  if (fontSizePt <= 11.25) {
    return '11pt';
  }
  return '12pt';
}

function buildExactFontSizeOverride(fontSizePt: number): readonly string[] {
  if (fontSizePt === 10 || fontSizePt === 11 || fontSizePt === 12) {
    return [];
  }
  const leadingPt = (fontSizePt * 1.2).toFixed(1);
  return [`\\AtBeginDocument{\\fontsize{${fontSizePt}pt}{${leadingPt}pt}\\selectfont}`];
}

export function getBoundedEntrySpacing(spacing: SpacingMode, overrides?: SpacingOverrides): string {
  const config = SPACING_CONFIGS[spacing];
  if (!config) {
    throw new RangeError(`Unsupported spacing mode: ${String(spacing)}`);
  }
  return overrides?.entryGapPt === undefined
    ? config.entrySpacing
    : `\\vspace{${formatSpacingPt(overrides.entryGapPt)}}`;
}

export interface BoundedPreambleOptions {
  readonly sansDefault?: boolean;
  /** The person's name, used for the PDF Title and Author properties (never the private resume title). */
  readonly pdfAuthorName?: string;
}

/** Keeps only characters that are safe inside a hyperref PDF string, so metadata never breaks a compile. */
export function sanitizePdfMetadataText(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} .,'’-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function buildPdfMetadataLines(authorName: string | undefined): readonly string[] {
  const name = sanitizePdfMetadataText(authorName ?? '');
  return name ? [`\\hypersetup{pdftitle={${name} - Resume},pdfauthor={${name}}}`] : [];
}

/**
 * Generates a strictly bounded, allowlisted LaTeX preamble from validated `LayoutSettings`.
 * Rejects any out-of-bounds values or unchecked raw LaTeX commands.
 */
export function buildBoundedLatexPreamble(
  layout: LayoutSettings,
  options: BoundedPreambleOptions = {},
): readonly string[] {
  const validated = layoutSettingsSchema.parse(layout);
  const paperOption = PAGE_SIZE_OPTIONS[validated.pageSize];
  const fontSizeOption = mapArticleFontSizePt(validated.fontSizePt);
  const exactSizeLines = buildExactFontSizeOverride(validated.fontSizePt);
  const fontPackageLines = FONT_PACKAGE_LINES[validated.fontId];
  const spacingConfig = SPACING_CONFIGS[validated.spacing];
  const overrides = validated.spacingOverrides;
  const accentLines = buildAccentPreambleLines(validated.accent);

  return [
    `\\documentclass[${fontSizeOption},${paperOption}]{article}`,
    '\\usepackage[T1]{fontenc}',
    '\\usepackage[utf8]{inputenc}',
    ...fontPackageLines,
    ...(options.sansDefault && validated.fontId === 'lmodern'
      ? ['\\renewcommand{\\familydefault}{\\sfdefault}']
      : []),
    `\\usepackage[margin=${validated.marginMm}mm]{geometry}`,
    '\\usepackage[hidelinks]{hyperref}',
    ...accentLines,
    ...buildColorPreambleLines(validated.colors, { colorPackageLoaded: accentLines.length > 0 }),
    ...buildPdfMetadataLines(options.pdfAuthorName),
    '\\input{glyphtounicode}',
    '\\pdfgentounicode=1',
    '\\pagestyle{empty}',
    '\\setlength{\\parindent}{0pt}',
    `\\setlength{\\parskip}{${overrides?.paragraphGapPt === undefined ? `${spacingConfig.parSkipPt}pt` : formatSpacingPt(overrides.paragraphGapPt)}}`,
    `\\linespread{${overrides?.lineSpread === undefined ? spacingConfig.lineSpread : formatSpacingNumber(overrides.lineSpread)}}`,
    ...exactSizeLines,
  ];
}
