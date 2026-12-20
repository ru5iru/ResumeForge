import type { AccentColorId } from '../core';

export interface AccentPaletteEntry {
  readonly id: AccentColorId;
  readonly label: string;
  readonly hex: string | null;
  readonly rgb: readonly [number, number, number] | null;
}

/**
 * Fixed, contrast-checked accent palette (RF-275). Every non-'none' colour
 * exceeds WCAG 2.1 AAA 7:1 contrast against pure white (#FFFFFF) and is
 * emitted via bare `\usepackage{color}` + lowercase `{rgb}` 0..1 floats
 * (proven GO on BusyTeX texlive-basic in RF-268).
 */
export const ACCENT_PALETTE: Readonly<Record<AccentColorId, AccentPaletteEntry>> = Object.freeze({
  none: { id: 'none', label: 'None (black)', hex: null, rgb: null },
  navy: { id: 'navy', label: 'Navy', hex: '#14365D', rgb: [20, 54, 93] },
  slate: { id: 'slate', label: 'Slate', hex: '#2D3A45', rgb: [45, 58, 69] },
  forest: { id: 'forest', label: 'Forest', hex: '#1B4332', rgb: [27, 67, 50] },
  burgundy: { id: 'burgundy', label: 'Burgundy', hex: '#5C1A2A', rgb: [92, 26, 42] },
});

function linearizeSrgbChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Computes WCAG 2.1 contrast ratio of an sRGB colour against pure white (#FFFFFF). */
export function computeContrastRatioAgainstWhite(rgb: readonly [number, number, number]): number {
  const [r, g, b] = rgb;
  const luminance =
    0.2126 * linearizeSrgbChannel(r) +
    0.7152 * linearizeSrgbChannel(g) +
    0.0722 * linearizeSrgbChannel(b);
  return 1.05 / (luminance + 0.05);
}

/**
 * Returns preamble lines to define `rfaccent` when an accent colour is active.
 * Returns an empty array for `'none'` so default template output is byte-identical.
 */
export function buildAccentPreambleLines(accent: AccentColorId): readonly string[] {
  const entry = ACCENT_PALETTE[accent];
  if (!entry || !entry.rgb) {
    return [];
  }
  const [r, g, b] = entry.rgb;
  const rgbSpec = `${(r / 255).toFixed(3)},${(g / 255).toFixed(3)},${(b / 255).toFixed(3)}`;
  return ['\\usepackage{color}', `\\definecolor{rfaccent}{rgb}{${rgbSpec}}`];
}

/** Wraps an escaped candidate name in `\textcolor{rfaccent}{...}` when an accent is active. */
export function applyAccentToLatexText(escapedText: string, accent: AccentColorId): string {
  if (accent === 'none' || escapedText.length === 0) {
    return escapedText;
  }
  return `\\textcolor{rfaccent}{${escapedText}}`;
}

/** Emits a `\rule{\linewidth}{...}` tinted with `rfaccent` when active, or exact default when `'none'`. */
export function formatAccentRule(thicknessPt: string, accent: AccentColorId): string {
  const base = `\\rule{\\linewidth}{${thicknessPt}}`;
  if (accent === 'none') {
    return base;
  }
  return `{\\color{rfaccent}${base}}`;
}

/** Emits `\hrule` tinted with `rfaccent` for Classic template when active, or exact `\hrule` when `'none'`. */
export function formatClassicAccentHrule(accent: AccentColorId): string {
  if (accent === 'none') {
    return '\\hrule';
  }
  return '{\\color{rfaccent}\\hrule}';
}
