import { describe, expect, it } from 'vitest';
import { extractEducationBlocks } from './educationExtractor';
import { normalizeParsingCopy } from './normalize';

describe('extractEducationBlocks', () => {
  it('extracts labeled institution, qualification, field, grade, and dates accurately', () => {
    const doc = normalizeParsingCopy(
      [
        'Institution: State University',
        'Qualification: BSc',
        'Field: Computer Science',
        'Grade: First Class Honours',
        'Dates: 2016 - 2020',
      ].join('\n'),
    );

    const result = extractEducationBlocks(doc.lines);
    expect(result.warnings).toEqual([]);
    expect(result.unparsedLines).toEqual([]);
    expect(result.candidates).toEqual([
      {
        institution: 'State University',
        qualification: 'BSc',
        field: 'Computer Science',
        grade: 'First Class Honours',
        start: { year: 2016 },
        end: { year: 2020 },
        unparsedLines: [],
        lineRange: { startLine: 1, endLine: 5 },
      },
    ]);
  });

  it('preserves unrecognized lines without inferring degree or institution', () => {
    const doc = normalizeParsingCopy(
      [
        'MSc Software Engineering, Tech Institute',
        '2020 - 2022',
        'Thesis on deterministic compilers',
      ].join('\n'),
    );

    const result = extractEducationBlocks(doc.lines);
    expect(result.candidates).toHaveLength(1);
    const block = result.candidates[0];
    expect(block?.institution).toBe('');
    expect(block?.qualification).toBe('');
    expect(block?.start).toEqual({ year: 2020 });
    expect(block?.end).toEqual({ year: 2022 });
    expect(block?.unparsedLines.map((l) => l.normalized)).toEqual([
      'MSc Software Engineering, Tech Institute',
      'Thesis on deterministic compilers',
    ]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('without degree inference');
  });
});
