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

  it('supports MM/YYYY dateStyle while preserving year-only dates and localized Present across all 5 languages (RF-290)', () => {
    expect(
      formatLatexDateRange(
        { start: { year: 2022, month: 1 }, end: { year: 2024, month: 11 } },
        { language: 'en', dateStyle: 'mon-yyyy' },
      ),
    ).toBe('Jan 2022 -- Nov 2024');
    expect(
      formatLatexDateRange(
        { start: { year: 2022, month: 1 }, end: { year: 2024, month: 11 } },
        { language: 'en', dateStyle: 'mm-yyyy' },
      ),
    ).toBe('01/2022 -- 11/2024');
    expect(
      formatLatexDateRange(
        { start: { year: 2019 }, end: { year: 2021 } },
        { language: 'de', dateStyle: 'mm-yyyy' },
      ),
    ).toBe('2019 -- 2021');
    expect(
      formatLatexDateRange(
        { start: { year: 2023, month: 3 }, current: true },
        { language: 'fr', dateStyle: 'mm-yyyy' },
      ),
    ).toBe('03/2023 -- Présent');
    expect(
      formatLatexDateRange(
        { start: { year: 2023, month: 3 }, current: true },
        { language: 'es', dateStyle: 'mm-yyyy' },
      ),
    ).toBe('03/2023 -- Actualidad');
    expect(
      formatLatexDateRange(
        { start: { year: 2023, month: 3 }, current: true },
        { language: 'de', dateStyle: 'mm-yyyy' },
      ),
    ).toBe('03/2023 -- Heute');
    expect(
      formatLatexDateRange(
        { start: { year: 2023, month: 3 }, current: true },
        { language: 'pt', dateStyle: 'mm-yyyy' },
      ),
    ).toBe('03/2023 -- Atual');
  });
});
