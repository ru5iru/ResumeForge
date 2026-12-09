import { layoutSettingsSchema } from '../core';
import type { ApprovedFontId, LayoutSettings, PageSize, SpacingMode } from '../core';

const PAGE_SIZE_OPTIONS: Readonly<Record<PageSize, string>> = {
  A4: 'a4paper',
  Letter: 'letterpaper',
};

const FONT_PACKAGE_LINES: Readonly<Record<ApprovedFontId, string>> = {
  lmodern: '\\usepackage{lmodern}',
  tgtermes: '\\usepackage{tgtermes}',
  tgheros: '\\usepackage{tgheros}',
  charter: '\\usepackage{charter}',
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

export function getBoundedEntrySpacing(spacing: SpacingMode): string {
  const config = SPACING_CONFIGS[spacing];
  if (!config) {
    throw new RangeError(`Unsupported spacing mode: ${String(spacing)}`);
  }
  return config.entrySpacing;
}

export interface BoundedPreambleOptions {
  readonly sansDefault?: boolean;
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
  const fontPackageLine = FONT_PACKAGE_LINES[validated.fontId];
  const spacingConfig = SPACING_CONFIGS[validated.spacing];

  return [
    `\\documentclass[${fontSizeOption},${paperOption}]{article}`,
    '\\usepackage[T1]{fontenc}',
    '\\usepackage[utf8]{inputenc}',
    fontPackageLine,
    ...(options.sansDefault ? ['\\renewcommand{\\familydefault}{\\sfdefault}'] : []),
    `\\usepackage[margin=${validated.marginMm}mm]{geometry}`,
    '\\usepackage[hidelinks]{hyperref}',
    '\\input{glyphtounicode}',
    '\\pdfgentounicode=1',
    '\\pagestyle{empty}',
    '\\setlength{\\parindent}{0pt}',
    `\\setlength{\\parskip}{${spacingConfig.parSkipPt}pt}`,
    `\\linespread{${spacingConfig.lineSpread}}`,
  ];
}
