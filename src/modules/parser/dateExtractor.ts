import { isReversedDateRange, type PartialDate } from '../core';
import type { SourceLineRange } from './normalize';

export type ParsedDateToken =
  | { readonly ok: true; readonly value: PartialDate }
  | {
      readonly ok: false;
      readonly ambiguous: boolean;
      readonly raw: string;
      readonly warning: string;
    };

export interface ExtractedDateRange {
  readonly start?: PartialDate;
  readonly end?: PartialDate;
  readonly current: boolean;
  readonly rawMatched: string;
  readonly lineRange: SourceLineRange;
  readonly warnings: ReadonlyArray<string>;
}

const MONTH_NAME_MAP: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const YEAR_ONLY_PATTERN = /^(19\d{2}|20\d{2}|2100)$/;
const MONTH_NAME_YEAR_PATTERN = /^([A-Za-z]{3,9})\.?,?\s+(19\d{2}|20\d{2}|2100)$/;
const ISO_YEAR_MONTH_PATTERN = /^(19\d{2}|20\d{2}|2100)[-/](0?[1-9]|1[0-2])$/;
const ISO_FULL_DATE_PATTERN = /^(19\d{2}|20\d{2}|2100)-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])$/;
const MONTH_YEAR_NUMERIC_PATTERN = /^(0?[1-9]|1[0-2])[/.-](19\d{2}|20\d{2}|2100)$/;
const SLASH_THREE_PART_PATTERN = /^(\d{1,2})[/-](\d{1,2})[/-](19\d{2}|20\d{2}|2100)$/;
const TWO_DIGIT_NUMERIC_PATTERN = /^(\d{1,2})[/-](\d{2})$/;
const PRESENT_PATTERN = /^(present|current|now|ongoing)$/i;

// Finds a date range in a line (e.g., "Jan 2022 - Present", "2020 – 2024", "03/04/2021 to 05/06/2022")
const DATE_TOKEN_FRAGMENT =
  '(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?,?\\s+(?:19|20)\\d{2}|(?:19|20)\\d{2}-\\d{1,2}-\\d{1,2}|(?:19|20)\\d{2}[-/]\\d{1,2}|\\d{1,2}[/-]\\d{1,2}[/-](?:19|20)\\d{2}|\\d{1,2}[/.-](?:19|20)\\d{2}|\\d{1,2}[/-]\\d{2}|(?:19|20)\\d{2})';
const RANGE_PATTERN = new RegExp(
  `(${DATE_TOKEN_FRAGMENT})\\s*(?:-|–|—|\\bto\\b)\\s*(Present|Current|Now|Ongoing|${DATE_TOKEN_FRAGMENT})`,
  'i',
);
const SINGLE_DATE_PATTERN = new RegExp(`\\b(${DATE_TOKEN_FRAGMENT})\\b`, 'i');

export function parsePartialDateToken(rawToken: string): ParsedDateToken {
  const token = rawToken.trim();

  if (YEAR_ONLY_PATTERN.test(token)) {
    return { ok: true, value: { year: Number(token) } };
  }

  const monthNameMatch = MONTH_NAME_YEAR_PATTERN.exec(token);
  if (monthNameMatch?.[1] && monthNameMatch[2]) {
    const month = MONTH_NAME_MAP[monthNameMatch[1].toLowerCase()];
    if (month !== undefined) {
      return { ok: true, value: { year: Number(monthNameMatch[2]), month } };
    }
  }

  const isoYmMatch = ISO_YEAR_MONTH_PATTERN.exec(token);
  if (isoYmMatch?.[1] && isoYmMatch[2]) {
    return { ok: true, value: { year: Number(isoYmMatch[1]), month: Number(isoYmMatch[2]) } };
  }

  const isoFullMatch = ISO_FULL_DATE_PATTERN.exec(token);
  if (isoFullMatch?.[1] && isoFullMatch[2]) {
    return { ok: true, value: { year: Number(isoFullMatch[1]), month: Number(isoFullMatch[2]) } };
  }

  const monthYearMatch = MONTH_YEAR_NUMERIC_PATTERN.exec(token);
  if (monthYearMatch?.[1] && monthYearMatch[2]) {
    return {
      ok: true,
      value: { year: Number(monthYearMatch[2]), month: Number(monthYearMatch[1]) },
    };
  }

  const threePartMatch = SLASH_THREE_PART_PATTERN.exec(token);
  if (threePartMatch?.[1] && threePartMatch[2] && threePartMatch[3]) {
    const first = Number(threePartMatch[1]);
    const second = Number(threePartMatch[2]);
    const year = Number(threePartMatch[3]);
    if (first >= 1 && first <= 12 && second >= 1 && second <= 12 && first !== second) {
      return {
        ok: false,
        ambiguous: true,
        raw: token,
        warning: `Ambiguous numeric date "${token}" (could be MM/DD/YYYY or DD/MM/YYYY); left for manual review.`,
      };
    }
    if (first > 12 && first <= 31 && second >= 1 && second <= 12) {
      return { ok: true, value: { year, month: second } };
    }
    if (second > 12 && second <= 31 && first >= 1 && first <= 12) {
      return { ok: true, value: { year, month: first } };
    }
    if (first === second && first >= 1 && first <= 12) {
      return { ok: true, value: { year, month: first } };
    }
  }

  if (TWO_DIGIT_NUMERIC_PATTERN.test(token)) {
    return {
      ok: false,
      ambiguous: true,
      raw: token,
      warning: `Ambiguous two-digit numeric date "${token}"; left for manual review.`,
    };
  }

  return {
    ok: false,
    ambiguous: false,
    raw: token,
    warning: `Unrecognized date "${token}"; left for manual review.`,
  };
}

/**
 * Extracts a partial date range (with Present/Current support) from a single line of text.
 * Preserves year-only precision and flags ambiguous numeric dates or reversed ranges without guessing.
 */
export function extractDateRangeFromText(
  text: string,
  lineNumber: number,
): ExtractedDateRange | null {
  const lineRange: SourceLineRange = { startLine: lineNumber, endLine: lineNumber };
  const warnings: string[] = [];

  const rangeMatch = RANGE_PATTERN.exec(text);
  if (rangeMatch?.[1] && rangeMatch[2]) {
    const startParsed = parsePartialDateToken(rangeMatch[1]);
    if (!startParsed.ok) {
      warnings.push(`Line ${lineNumber}: ${startParsed.warning}`);
    }

    const endToken = rangeMatch[2].trim();
    const isPresent = PRESENT_PATTERN.test(endToken);
    let endDate: PartialDate | undefined;

    if (!isPresent) {
      const endParsed = parsePartialDateToken(endToken);
      if (endParsed.ok) {
        endDate = endParsed.value;
      } else {
        warnings.push(`Line ${lineNumber}: ${endParsed.warning}`);
      }
    }

    const startDate = startParsed.ok ? startParsed.value : undefined;
    if (startDate && endDate && isReversedDateRange(startDate, endDate)) {
      warnings.push(
        `Line ${lineNumber}: End date precedes start date (${rangeMatch[0]}); flagged for review.`,
      );
    }

    return {
      ...(startDate ? { start: startDate } : {}),
      ...(endDate ? { end: endDate } : {}),
      current: isPresent,
      rawMatched: rangeMatch[0],
      lineRange,
      warnings,
    };
  }

  const singleMatch = SINGLE_DATE_PATTERN.exec(text);
  if (singleMatch?.[1]) {
    const parsed = parsePartialDateToken(singleMatch[1]);
    if (!parsed.ok) {
      warnings.push(`Line ${lineNumber}: ${parsed.warning}`);
    }
    return {
      ...(parsed.ok ? { start: parsed.value } : {}),
      current: false,
      rawMatched: singleMatch[1],
      lineRange,
      warnings,
    };
  }

  return null;
}
