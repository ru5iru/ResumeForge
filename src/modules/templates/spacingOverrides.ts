import type { SpacingOverrides } from '../core';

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

/** Vertical gap above a section heading: the override, or the template's own default LaTeX. */
export function sectionGapLatex(
  overrides: SpacingOverrides | undefined,
  defaultLatex: string,
): string {
  return overrides?.sectionGapPt === undefined
    ? defaultLatex
    : `\\vspace{${formatSpacingPt(overrides.sectionGapPt)}}`;
}
