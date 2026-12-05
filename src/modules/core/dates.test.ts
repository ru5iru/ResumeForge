import { describe, expect, it } from 'vitest';
import {
  comparePartialDates,
  dateRangeSchema,
  formatPartialDate,
  isReversedDateRange,
  partialDateSchema,
} from './index';

describe('core partial dates and date ranges', () => {
  it('validates year-only and year+month partial dates without inventing missing precision', () => {
    const yearOnly = partialDateSchema.parse({ year: 2024 });
    expect(yearOnly).toEqual({ year: 2024 });
    expect(yearOnly.month).toBeUndefined();
    expect('month' in yearOnly).toBe(false);

    const jan = partialDateSchema.parse({ year: 2024, month: 1 });
    const dec = partialDateSchema.parse({ year: 2024, month: 12 });
    expect(jan).toEqual({ year: 2024, month: 1 });
    expect(dec).toEqual({ year: 2024, month: 12 });
  });

  it('rejects invalid months, out-of-range or fractional years, and extra day precision', () => {
    for (const invalid of [
      { year: 2024, month: 0 },
      { year: 2024, month: 13 },
      { year: 2024, month: 3.5 },
      { year: 1899 },
      { year: 2101 },
      { year: 2024.5 },
      { year: '2024' },
      { year: 2024, month: 5, day: 12 },
    ]) {
      expect(
        partialDateSchema.safeParse(invalid).success,
        `expected ${JSON.stringify(invalid)} to fail`,
      ).toBe(false);
    }
  });

  it('compares partial dates and detects reversed ranges without inventing missing months', () => {
    expect(comparePartialDates({ year: 2022 }, { year: 2024 })).toBe(-1);
    expect(comparePartialDates({ year: 2025 }, { year: 2024 })).toBe(1);
    expect(comparePartialDates({ year: 2024 }, { year: 2024 })).toBe(0);
    expect(comparePartialDates({ year: 2024, month: 3 }, { year: 2024, month: 8 })).toBe(-1);
    expect(comparePartialDates({ year: 2024, month: 8 }, { year: 2024, month: 3 })).toBe(1);
    expect(comparePartialDates({ year: 2024, month: 6 }, { year: 2024, month: 6 })).toBe(0);

    // Same year with mixed precision is indeterminate, not falsely reversed
    expect(comparePartialDates({ year: 2024 }, { year: 2024, month: 6 })).toBeNull();
    expect(comparePartialDates({ year: 2024, month: 6 }, { year: 2024 })).toBeNull();
    expect(isReversedDateRange({ year: 2024 }, { year: 2024, month: 6 })).toBe(false);
    expect(isReversedDateRange({ year: 2024, month: 6 }, { year: 2024 })).toBe(false);

    // Strictly reversed known dates
    expect(isReversedDateRange({ year: 2025 }, { year: 2024 })).toBe(true);
    expect(isReversedDateRange({ year: 2024, month: 9 }, { year: 2024, month: 2 })).toBe(true);
  });

  it('enforces dateRangeSchema rules (rejects current + end and reversed known dates)', () => {
    expect(dateRangeSchema.parse({ start: { year: 2022, month: 1 }, current: true })).toEqual({
      start: { year: 2022, month: 1 },
      current: true,
    });

    expect(
      dateRangeSchema.parse({
        start: { year: 2020 },
        end: { year: 2023, month: 6 },
        current: false,
      }),
    ).toEqual({
      start: { year: 2020 },
      end: { year: 2023, month: 6 },
      current: false,
    });

    // Reject current: true with end date
    const currentWithEnd = dateRangeSchema.safeParse({
      start: { year: 2022 },
      end: { year: 2024 },
      current: true,
    });
    expect(currentWithEnd.success).toBe(false);

    // Reject reversed known dates
    const reversed = dateRangeSchema.safeParse({
      start: { year: 2024, month: 10 },
      end: { year: 2024, month: 2 },
      current: false,
    });
    expect(reversed.success).toBe(false);
  });

  it('formats partial dates deterministically while preserving precision', () => {
    expect(formatPartialDate({ year: 2024 })).toBe('2024');
    expect(formatPartialDate({ year: 2024, month: 1 })).toBe('Jan 2024');
    expect(formatPartialDate({ year: 2024, month: 12 })).toBe('Dec 2024');
  });
});
