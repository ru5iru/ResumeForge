import { describe, expect, it } from 'vitest';
import { extractDateRangeFromText, parsePartialDateToken } from './dateExtractor';

describe('parsePartialDateToken and extractDateRangeFromText', () => {
  it('preserves year-only precision and parses named-month + Present ranges accurately', () => {
    const yearRange = extractDateRangeFromText('Acme Corp (2020 - 2024)', 5);
    expect(yearRange).toEqual({
      start: { year: 2020 },
      end: { year: 2024 },
      current: false,
      rawMatched: '2020 - 2024',
      lineRange: { startLine: 5, endLine: 5 },
      warnings: [],
    });
    expect(yearRange?.start?.month).toBeUndefined();

    const presentRange = extractDateRangeFromText('Jan 2022 – Present', 8);
    expect(presentRange).toEqual({
      start: { year: 2022, month: 1 },
      current: true,
      rawMatched: 'Jan 2022 – Present',
      lineRange: { startLine: 8, endLine: 8 },
      warnings: [],
    });
    expect(presentRange?.end).toBeUndefined();
  });

  it('flags ambiguous numeric dates without guessing and flags reversed date ranges', () => {
    const ambiguous = parsePartialDateToken('03/04/2022');
    expect(ambiguous.ok).toBe(false);
    if (!ambiguous.ok) {
      expect(ambiguous.ambiguous).toBe(true);
      expect(ambiguous.warning).toContain('Ambiguous numeric date');
    }

    const ambiguousRange = extractDateRangeFromText('Dates: 03/04/2021 - 05/06/2023', 10);
    expect(ambiguousRange?.start).toBeUndefined();
    expect(ambiguousRange?.end).toBeUndefined();
    expect(ambiguousRange?.warnings).toHaveLength(2);

    const reversed = extractDateRangeFromText('2024 - 2020', 12);
    expect(reversed?.start).toEqual({ year: 2024 });
    expect(reversed?.end).toEqual({ year: 2020 });
    expect(reversed?.warnings).toHaveLength(1);
    expect(reversed?.warnings[0]).toContain('End date precedes start date');
  });

  it('parses unambiguous DD/MM/YYYY and YYYY-MM formats cleanly', () => {
    expect(parsePartialDateToken('25/11/2022')).toEqual({
      ok: true,
      value: { year: 2022, month: 11 },
    });
    expect(parsePartialDateToken('2023-07')).toEqual({ ok: true, value: { year: 2023, month: 7 } });
  });
});
