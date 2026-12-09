import { describe, expect, it } from 'vitest';
import { formatLatexDateRange, formatLatexPartialDate } from './dateFormatter';

describe('formatLatexPartialDate & formatLatexDateRange (RF-087)', () => {
  it('retains year-only precision and Present without locale or timezone drift', () => {
    expect(formatLatexPartialDate({ year: 2021 })).toBe('2021');
    expect(formatLatexPartialDate({ year: 2022, month: 1 })).toBe('Jan 2022');
    expect(formatLatexPartialDate({ year: 2025, month: 12 })).toBe('Dec 2025');

    expect(formatLatexDateRange({ start: { year: 2018 }, end: { year: 2022 } })).toBe(
      '2018 -- 2022',
    );
    expect(formatLatexDateRange({ start: { year: 2022, month: 3 }, current: true })).toBe(
      'Mar 2022 -- Present',
    );
    expect(formatLatexDateRange({ start: { year: 2021 }, current: true })).toBe('2021 -- Present');
    expect(formatLatexDateRange({ current: true })).toBe('Present');
    expect(formatLatexDateRange({ start: { year: 2024 } })).toBe('2024');
    expect(formatLatexDateRange({ end: { year: 2020, month: 5 } })).toBe('May 2020');
    expect(formatLatexDateRange({})).toBe('');
  });

  it('rejects out-of-range months deterministically', () => {
    expect(() => formatLatexPartialDate({ year: 2024, month: 13 })).toThrow(RangeError);
  });
});
