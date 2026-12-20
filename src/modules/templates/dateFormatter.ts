import type { DateStyle, DocumentLanguage, PartialDate } from '../core';
import { getDocumentLanguageStrings } from './documentLanguage';

export interface LatexDateRangeInput {
  readonly start?: PartialDate | undefined;
  readonly end?: PartialDate | undefined;
  readonly current?: boolean | undefined;
}

export interface LatexDateFormatOptions {
  readonly language?: DocumentLanguage | undefined;
  readonly dateStyle?: DateStyle | undefined;
}

/**
 * Pure, locale-deterministic partial-date formatter for LaTeX output.
 * Never constructs a JS `Date` or uses `Intl.DateTimeFormat`, preventing timezone or host-locale
 * drift and preserving year-only precision verbatim.
 */
export function formatLatexPartialDate(
  date: PartialDate,
  options: LatexDateFormatOptions = {},
): string {
  const year = String(date.year);
  if (date.month === undefined) {
    return year;
  }
  if (!Number.isInteger(date.month) || date.month < 1 || date.month > 12) {
    throw new RangeError(`Invalid month: ${String(date.month)}`);
  }
  if (options.dateStyle === 'mm-yyyy') {
    return `${String(date.month).padStart(2, '0')}/${year}`;
  }
  const strings = getDocumentLanguageStrings(options.language);
  return `${strings.months[date.month - 1]} ${year}`;
}

/**
 * Formats a partial date range using LaTeX en-dash (`--`) while retaining year-only precision
 * and localized `Present` labels for current roles.
 */
export function formatLatexDateRange(
  range: LatexDateRangeInput,
  options: LatexDateFormatOptions = {},
): string {
  const strings = getDocumentLanguageStrings(options.language);
  const startLabel = range.start ? formatLatexPartialDate(range.start, options) : null;
  const endLabel = range.current
    ? strings.present
    : range.end
      ? formatLatexPartialDate(range.end, options)
      : null;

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
