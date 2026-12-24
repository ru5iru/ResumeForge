export type OverflowWarningKind = 'overfull_hbox' | 'overfull_vbox' | 'multi_page';

export interface OverflowWarning {
  readonly kind: OverflowWarningKind;
  readonly severity: 'warning' | 'info';
  readonly overflowPt?: number | undefined;
  readonly pageCount?: number | undefined;
  readonly lineHint?: string | undefined;
  readonly message: string;
}

const OVERFULL_HBOX_PATTERN =
  /Overfull \\hbox \(([0-9]+(?:\.[0-9]+)?)pt too wide\)[^\n]*?(?:at lines? ([0-9]+(?:--[0-9]+)?)|$)/gm;
const OVERFULL_VBOX_PATTERN = /Overfull \\vbox \(([0-9]+(?:\.[0-9]+)?)pt too high\)/g;
const OUTPUT_PAGES_PATTERN = /Output written on [^\n]+\((\d+) pages?,/;

const FORBIDDEN_CLIP_OR_SHRINK_MACROS = [
  '\\scalebox',
  '\\resizebox',
  '\\adjustbox',
  '\\clip',
  '\\begin{minipage}',
] as const;

export function extractCompiledPageCount(log: string): number | null {
  const match = OUTPUT_PAGES_PATTERN.exec(log);
  if (!match || !match[1]) {
    return null;
  }
  const count = Number(match[1]);
  return Number.isInteger(count) && count >= 1 ? count : null;
}

/**
 * Parses `pdflatex` compiler logs for horizontal/vertical overflow (`Overfull \hbox` / `\vbox`)
 * and multi-page output (>2 pages) without modifying or truncating user content.
 */
export function parseCompilerOverflowWarnings(log: string): readonly OverflowWarning[] {
  const warnings: OverflowWarning[] = [];

  for (const match of log.matchAll(OVERFULL_HBOX_PATTERN)) {
    const overflowPt = Number(match[1]);
    const lineHint = match[2];
    warnings.push({
      kind: 'overfull_hbox',
      severity: 'warning',
      overflowPt,
      ...(lineHint ? { lineHint } : {}),
      message: lineHint
        ? `Horizontal overflow of ${overflowPt}pt detected at line ${lineHint}. Consider shortening long unbroken text or URLs.`
        : `Horizontal overflow of ${overflowPt}pt detected. Consider shortening long unbroken text or URLs.`,
    });
  }

  for (const match of log.matchAll(OVERFULL_VBOX_PATTERN)) {
    const overflowPt = Number(match[1]);
    warnings.push({
      kind: 'overfull_vbox',
      severity: 'warning',
      overflowPt,
      message: `Vertical overflow of ${overflowPt}pt detected. Content continues without silent clipping.`,
    });
  }

  const pageCount = extractCompiledPageCount(log);
  if (pageCount !== null && pageCount > 2) {
    warnings.push({
      kind: 'multi_page',
      severity: 'info',
      pageCount,
      message: `Resume spans ${pageCount} pages. ResumeForge preserves all content without silently shrinking fonts or clipping pages.`,
    });
  }

  return warnings;
}

/**
 * Verifies generated LaTeX source contains zero silent clipping or auto-shrinking macros.
 */
export function findForbiddenClipOrShrinkMacros(
  source: string,
  /** Macros a template may use on purpose (column and photo layouts may use `\\begin{minipage}`). */
  allowed: readonly string[] = [],
): readonly string[] {
  return FORBIDDEN_CLIP_OR_SHRINK_MACROS.filter(
    (macro) => !allowed.includes(macro) && source.includes(macro),
  );
}
