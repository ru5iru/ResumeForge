import { hexToRgb, type ResumeColors } from '../core';

const COLOR_NAMES = {
  background: 'rfbackground',
  text: 'rftext',
  heading: 'rfheading',
} as const;

function rgbSpec(hex: string): string {
  return hexToRgb(hex)
    .map((channel) => (channel / 255).toFixed(3))
    .join(',');
}

/**
 * Preamble lines for the user-chosen page colours (RF-307, ADR-0010).
 * Returns `[]` when no colour is set so default output stays byte-identical.
 * `\usepackage{color}` is omitted when the accent lines already load it.
 */
export function buildColorPreambleLines(
  colors: ResumeColors | undefined,
  options: { readonly colorPackageLoaded?: boolean } = {},
): readonly string[] {
  if (!colors) {
    return [];
  }
  const definitions: string[] = [];
  const activations: string[] = [];
  for (const key of ['background', 'text', 'heading'] as const) {
    const hex = colors[key];
    if (hex === undefined) {
      continue;
    }
    definitions.push(`\\definecolor{${COLOR_NAMES[key]}}{rgb}{${rgbSpec(hex)}}`);
    if (key === 'background') {
      activations.push('\\pagecolor{rfbackground}');
    } else if (key === 'text') {
      activations.push('\\color{rftext}');
    }
  }
  if (definitions.length === 0) {
    return [];
  }
  return [
    ...(options.colorPackageLoaded ? [] : ['\\usepackage{color}']),
    ...definitions,
    ...activations,
  ];
}

/** Wraps an escaped section heading in `\textcolor{rfheading}{…}` when a heading colour is set. */
export function applyHeadingColor(
  escapedHeading: string,
  colors: ResumeColors | undefined,
): string {
  if (!colors?.heading || escapedHeading.length === 0) {
    return escapedHeading;
  }
  return `\\textcolor{rfheading}{${escapedHeading}}`;
}
