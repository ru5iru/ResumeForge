import type { LayoutSettings } from '../core';

/**
 * Formats a validated override as a short, deterministic LaTeX number (no exponent, no trailing
 * zeros, never locale-dependent). Only numbers that passed `spacingOverridesSchema` reach here.
 */
export function formatSpacingNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

export function formatSpacingPt(value: number): string {
  return `${formatSpacingNumber(value)}pt`;
}

type SpacingLayout = Pick<LayoutSettings, 'spacingOverrides' | 'sectionSpacing'>;

/**
 * Vertical gap above a section heading. Order (ADR-0012): that section's own value, else the
 * document-wide override (ADR-0009), else the template's own default LaTeX.
 */
export function sectionGapLatex(
  layout: SpacingLayout,
  defaultLatex: string,
  sectionKey: string,
): string {
  const own = layout.sectionSpacing?.[sectionKey]?.gapAbovePt;
  const global = layout.spacingOverrides?.sectionGapPt;
  const value = own ?? global;
  return value === undefined ? defaultLatex : `\\vspace{${formatSpacingPt(value)}}`;
}

/**
 * Entry spacing for one section: its own value (ADR-0012), else the template/preset value passed in
 * (which already reflects the document-wide override).
 */
export function entrySpacingFor(
  layout: Pick<LayoutSettings, 'sectionSpacing'>,
  sectionKey: string,
  fallback: string,
): string {
  const own = layout.sectionSpacing?.[sectionKey]?.entryGapPt;
  return own === undefined ? fallback : `\\vspace{${formatSpacingPt(own)}}`;
}

/** Extra space between a heading and its content, or an empty string when none is set. */
export function headingGapLatex(layout: Pick<LayoutSettings, 'spacingOverrides'>): string {
  const value = layout.spacingOverrides?.headingGapPt;
  return value === undefined || value === 0 ? '' : `\\vspace{${formatSpacingPt(value)}}`;
}
