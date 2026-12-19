import type { BulletItem } from '../core';
import { escapeLatexText } from './escapeLatex';

export interface LatexBulletListOptions {
  /**
   * When true, applies compact list spacing (`1pt` topsep/itemsep, `0pt` parskip/parsep/partopsep)
   * using core LaTeX `\setlength` commands inside a local group (verified in RF-268; no `enumitem` required).
   */
  readonly tight?: boolean | undefined;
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

  if (options.tight) {
    return `{\\setlength{\\topsep}{1pt}\\setlength{\\partopsep}{0pt}\\begin{itemize}\\setlength{\\itemsep}{1pt}\\setlength{\\parskip}{0pt}\\setlength{\\parsep}{0pt}\n${formattedItems.join('\n')}\n\\end{itemize}}`;
  }

  return `\\begin{itemize}\n${formattedItems.join('\n')}\n\\end{itemize}`;
}
