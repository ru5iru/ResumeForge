import { partialDateSchema } from '../../modules/core';
import type { PartialDate } from '../../modules/core';

export type PartialDateParseResult =
  | { readonly ok: true; readonly value: PartialDate | undefined }
  | { readonly ok: false; readonly error: string };

export function partialDateToStrings(date?: PartialDate): {
  readonly year: string;
  readonly month: string;
} {
  if (!date) {
    return { year: '', month: '' };
  }
  return {
    year: String(date.year),
    month: date.month !== undefined ? String(date.month) : '',
  };
}

export function parsePartialDateInputs(
  yearRaw: string,
  monthRaw: string,
  label: string,
): PartialDateParseResult {
  const yearTrimmed = yearRaw.trim();
  const monthTrimmed = monthRaw.trim();

  if (yearTrimmed.length === 0 && monthTrimmed.length === 0) {
    return { ok: true, value: undefined };
  }

  if (yearTrimmed.length === 0) {
    return { ok: false, error: `${label} year is required when month is provided` };
  }

  if (!/^\d{4}$/.test(yearTrimmed)) {
    return { ok: false, error: `${label} year must be a 4-digit year` };
  }

  const candidate: Record<string, unknown> = {
    year: Number(yearTrimmed),
  };

  if (monthTrimmed.length > 0) {
    if (!/^\d{1,2}$/.test(monthTrimmed)) {
      return { ok: false, error: `${label} month must be a number between 1 and 12` };
    }
    candidate.month = Number(monthTrimmed);
  }

  const parsed = partialDateSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? `${label} date is invalid`,
    };
  }

  return { ok: true, value: parsed.data };
}
