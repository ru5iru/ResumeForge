import type { BulletItem } from '../core';
import { escapeLatexText } from './escapeLatex';

export interface LatexBulletListOptions {
  /** Optional safe enumitem options such as `leftmargin=*,nosep`. Must come from template code, never user input. */
  readonly listOptions?: string | undefined;
}

/**
 * Escapes a single (possibly multi-line) bullet entry for safe inclusion inside `\item`.
 * Joins multi-line entries with `\newline ` so they remain within the same list item,
 * and prefixes leading `[` with `{}` so LaTeX never parses user text as an optional `\item[...]` label.
 */
export function formatLatexBulletText(rawText: string): string {
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return '';
  }

  const escaped = lines.map((line) => escapeLatexText(line)).join(' \\newline ');
  return escaped.startsWith('[') ? `{}${escaped}` : escaped;
}

/**
 * Renders a LaTeX `itemize` environment from escaped bullet items.
 * Omits blank entries, returns `''` when no non-empty bullets exist (preventing TeX missing-`\item` errors),
 * and guarantees untrusted bullet content cannot escape or close the `itemize` environment.
 */
export function renderLatexBulletList(
  bullets: readonly (BulletItem | string)[],
  options: LatexBulletListOptions = {},
): string {
  const formattedItems: string[] = [];

  for (const bullet of bullets) {
    const raw = typeof bullet === 'string' ? bullet : bullet.text;
    const formatted = formatLatexBulletText(raw);
    if (formatted.length > 0) {
      formattedItems.push(`  \\item ${formatted}`);
    }
  }

  if (formattedItems.length === 0) {
    return '';
  }

  const envHeader = options.listOptions
    ? `\\begin{itemize}[${options.listOptions}]`
    : '\\begin{itemize}';

  return `${envHeader}\n${formattedItems.join('\n')}\n\\end{itemize}`;
}
