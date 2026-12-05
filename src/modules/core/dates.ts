import { z } from 'zod';

export const MIN_RESUME_YEAR = 1900;
export const MAX_RESUME_YEAR = 2100;

const MONTH_ABBREVIATIONS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const partialDateSchema = z
  .object({
    year: z
      .number()
      .int('Year must be a whole integer')
      .min(MIN_RESUME_YEAR, `Year must be at least ${MIN_RESUME_YEAR}`)
      .max(MAX_RESUME_YEAR, `Year must be at most ${MAX_RESUME_YEAR}`),
    month: z
      .number()
      .int('Month must be a whole integer')
      .min(1, 'Month must be between 1 and 12')
      .max(12, 'Month must be between 1 and 12')
      .optional(),
  })
  .strict();

export type PartialDate = z.infer<typeof partialDateSchema>;

/**
 * Compares two partial dates without inventing missing month precision.
 * Returns -1 if a < b, 1 if a > b, 0 if equal, or null when same year has mixed precision.
 */
export function comparePartialDates(a: PartialDate, b: PartialDate): -1 | 0 | 1 | null {
  if (a.year !== b.year) {
    return a.year < b.year ? -1 : 1;
  }
  if (a.month === undefined && b.month === undefined) {
    return 0;
  }
  if (a.month === undefined || b.month === undefined) {
    return null;
  }
  if (a.month === b.month) {
    return 0;
  }
  return a.month < b.month ? -1 : 1;
}

export function isReversedDateRange(
  start: PartialDate | undefined,
  end: PartialDate | undefined,
): boolean {
  if (!start || !end) {
    return false;
  }
  return comparePartialDates(start, end) === 1;
}

export const dateRangeSchema = z
  .object({
    start: partialDateSchema.optional(),
    end: partialDateSchema.optional(),
    current: z.boolean().default(false),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.current && value.end !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'End date cannot be set when entry is marked as current',
      });
    }
    if (isReversedDateRange(value.start, value.end)) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'End date cannot precede start date',
      });
    }
  });

export type DateRange = z.infer<typeof dateRangeSchema>;

/**
 * Formats a PartialDate deterministically without using JS Date conversion
 * (avoiding timezone shifts and invented day/month precision).
 */
export function formatPartialDate(date: PartialDate): string {
  if (date.month === undefined) {
    return String(date.year);
  }
  const monthLabel = MONTH_ABBREVIATIONS[date.month - 1];
  if (!monthLabel) {
    throw new RangeError(`Invalid month value: ${date.month}`);
  }
  return `${monthLabel} ${date.year}`;
}
