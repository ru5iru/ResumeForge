import { z } from 'zod';
import type { AccentColorId } from './layout';

/** Six-digit uppercase hex only: no names, no short forms, nothing that can carry LaTeX text. */
export const HEX_COLOR_PATTERN = /^#[0-9A-F]{6}$/;
export const hexColorSchema = z
  .string()
  .regex(HEX_COLOR_PATTERN, 'Use a six-digit hex colour such as #1A2B3C');

export const DEFAULT_PAGE_BACKGROUND = '#FFFFFF';
export const DEFAULT_TEXT_COLOR = '#000000';
/** WCAG 2.1 AA for body and heading text. */
export const MIN_TEXT_CONTRAST = 4.5;
/** The accent only colours the large candidate name and rules, so the large-text threshold applies. */
export const MIN_ACCENT_CONTRAST = 3;

export const COLOR_KEYS = ['background', 'text', 'heading'] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const resumeColorsSchema = z
  .object({
    background: hexColorSchema.optional(),
    text: hexColorSchema.optional(),
    heading: hexColorSchema.optional(),
  })
  .strict();
export type ResumeColors = z.infer<typeof resumeColorsSchema>;

/** Same values as `ACCENT_PALETTE` in the templates module (a unit test keeps them equal). */
export const ACCENT_COLOR_HEX: Readonly<Record<AccentColorId, string | null>> = Object.freeze({
  none: null,
  navy: '#14365D',
  slate: '#2D3A45',
  forest: '#1B4332',
  burgundy: '#5C1A2A',
});

export function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function channel(value255: number): number {
  const s = value255 / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.1 contrast ratio between two hex colours (1 to 21). */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export interface ColorContrastIssue {
  readonly field: ColorKey | 'accent';
  readonly ratio: number;
  readonly required: number;
  readonly message: string;
}

function formatRatio(ratio: number): string {
  return (Math.floor(ratio * 10) / 10).toFixed(1);
}

export function effectiveColors(colors: ResumeColors | undefined) {
  const background = colors?.background ?? DEFAULT_PAGE_BACKGROUND;
  const text = colors?.text ?? DEFAULT_TEXT_COLOR;
  return { background, text, heading: colors?.heading ?? text };
}

/**
 * Contrast rules of ADR-0010. Nothing is reported when no colour is set, so documents without
 * colours are never affected (the default pair and the accents are checked against white elsewhere).
 */
export function evaluateColorContrast(
  colors: ResumeColors | undefined,
  accent: AccentColorId,
): readonly ColorContrastIssue[] {
  if (!colors || Object.keys(colors).length === 0) {
    return [];
  }
  const eff = effectiveColors(colors);
  const issues: ColorContrastIssue[] = [];

  const textRatio = contrastRatio(eff.text, eff.background);
  if (textRatio < MIN_TEXT_CONTRAST) {
    issues.push({
      field: 'text',
      ratio: textRatio,
      required: MIN_TEXT_CONTRAST,
      message: `Text contrast is ${formatRatio(textRatio)}:1; at least ${MIN_TEXT_CONTRAST}:1 is needed on this background`,
    });
  }
  const headingRatio = contrastRatio(eff.heading, eff.background);
  if (colors.heading !== undefined && headingRatio < MIN_TEXT_CONTRAST) {
    issues.push({
      field: 'heading',
      ratio: headingRatio,
      required: MIN_TEXT_CONTRAST,
      message: `Heading contrast is ${formatRatio(headingRatio)}:1; at least ${MIN_TEXT_CONTRAST}:1 is needed on this background`,
    });
  }
  const accentHex = ACCENT_COLOR_HEX[accent];
  if (colors.background !== undefined && accentHex) {
    const accentRatio = contrastRatio(accentHex, eff.background);
    if (accentRatio < MIN_ACCENT_CONTRAST) {
      issues.push({
        field: 'accent',
        ratio: accentRatio,
        required: MIN_ACCENT_CONTRAST,
        message: `The ${accent} accent has contrast ${formatRatio(accentRatio)}:1 on this background; choose another accent or None`,
      });
    }
  }
  return issues;
}
