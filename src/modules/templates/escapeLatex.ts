const LATEX_SPECIAL_CHAR_MAP: Readonly<Record<string, string>> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  $: '\\$',
  '&': '\\&',
  '%': '\\%',
  '#': '\\#',
  _: '\\_',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
  // RF-200: Deterministic symbol mappings supported by pdfLaTeX + lmodern
  '€': '\\texteuro{}',
  '≥': '$\\ge$',
  '≤': '$\\le$',
  '→': '$\\rightarrow$',
  '←': '$\\leftarrow$',
  '≠': '$\\ne$',
  '±': '$\\pm$',
  '×': '$\\times$',
  '÷': '$\\div$',
  '≈': '$\\approx$',
  '∞': '$\\infty$',
  '™': '\\texttrademark{}',
  '©': '\\textcopyright{}',
  '®': '\\textregistered{}',
};

const LATEX_SPECIAL_CHAR_PATTERN = /[\\{}$&%#_^~€≥≤→←≠±×÷≈∞™©®]/g;

// Strip disallowed C0/DEL control bytes while preserving \n and \t
const DISALLOWED_CONTROL_CHARS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g; // eslint-disable-line no-control-regex

/**
 * Pure single-pass LaTeX plain-text escaper.
 * Escapes all ten LaTeX special characters (\, {, }, $, &, %, #, _, ^, ~) exactly once
 * so untrusted user input can never insert commands, groups, math mode, or comments.
 */
export function escapeLatexText(input: string): string {
  const normalized = input.replace(/\r\n?/g, '\n').replace(DISALLOWED_CONTROL_CHARS, '');
  return normalized.replace(LATEX_SPECIAL_CHAR_PATTERN, (char) => {
    return LATEX_SPECIAL_CHAR_MAP[char] ?? char;
  });
}

/**
 * Single-line variant of `escapeLatexText` for headings, titles, names, and inline labels.
 * Collapses line breaks and tabs to spaces before escaping so inline fields cannot break
 * macro arguments or inject paragraph breaks.
 */
export function escapeLatexInline(input: string): string {
  const singleLine = input
    .replace(/\r\n?/g, '\n')
    .replace(DISALLOWED_CONTROL_CHARS, '')
    .replace(/[\n\t]+/g, ' ');
  return singleLine.replace(LATEX_SPECIAL_CHAR_PATTERN, (char) => {
    return LATEX_SPECIAL_CHAR_MAP[char] ?? char;
  });
}
