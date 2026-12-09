import { formatPartialDate } from '../core';
import type { PartialDate } from '../core';

export interface LatexDateRangeInput {
  readonly start?: PartialDate | undefined;
  readonly end?: PartialDate | undefined;
  readonly current?: boolean | undefined;
}

/**
 * Pure, locale-independent partial-date formatter for LaTeX output.
 * Never constructs a JS `Date` or uses `Intl.DateTimeFormat`, preventing timezone or locale drift
 * and preserving year-only precision verbatim.
 */
export function formatLatexPartialDate(date: PartialDate): string {
  return formatPartialDate(date);
}

/**
 * Formats a partial date range using LaTeX en-dash (`--`) while retaining year-only precision
 * and explicit `Present` labels for current roles.
 */
export function formatLatexDateRange(range: LatexDateRangeInput): string {
  const startLabel = range.start ? formatLatexPartialDate(range.start) : null;
  const endLabel = range.current ? 'Present' : range.end ? formatLatexPartialDate(range.end) : null;

  if (startLabel && endLabel) {
    return `${startLabel} -- ${endLabel}`;
  }
  if (startLabel) {
    return startLabel;
  }
  if (endLabel) {
    return endLabel;
  }
  return '';
}
