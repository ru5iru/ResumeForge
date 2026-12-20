import { describe, expect, it } from 'vitest';
import { parseResume } from './parseResume';

describe('parseResume provenance report', () => {
  it('accounts for every single non-blank line as either mapped or unparsed with zero silent loss', () => {
    const raw = [
      'Name: Alex Example',
      'Unlabeled Tagline Line',
      'Email: alex@example.invalid | Phone: (555) 010-1234',
      '',
      'SUMMARY',
      'Deterministic local-first engineer.',
      '',
      'EXPERIENCE',
      'Company: Acme Corp',
      'Role: Staff Engineer',
      'Dates: Jan 2022 - Present',
      '- Shipped offline WASM compiler',
      '',
      'Unlabeled Role Line',
      '- Kept bullet under unlabeled block',
      '',
      'SKILLS',
      'Languages: C++, C#, .NET, TypeScript',
      '',
      'CONFERENCE TALKS',
      '- Open-source mentor',
    ].join('\n');

    const report = parseResume(raw);

    const nonBlankLineNumbers = report.document.lines
      .filter((line) => !line.isBlank)
      .map((line) => line.lineNumber);

    const accounted = new Set([
      ...report.mappedLineNumbers,
      ...report.unparsedLines.map((line) => line.lineNumber),
    ]);

    // Every non-blank line must be accounted for, and mapped/unparsed must be disjoint
    expect(accounted.size).toBe(nonBlankLineNumbers.length);
    for (const lineNum of nonBlankLineNumbers) {
      expect(accounted.has(lineNum)).toBe(true);
    }

    const mappedSet = new Set(report.mappedLineNumbers);
    for (const unparsed of report.unparsedLines) {
      expect(mappedSet.has(unparsed.lineNumber)).toBe(false);
    }

    // Verify unlabeled lines landed in unparsedLines explicitly
    expect(report.unparsedLines.map((l) => l.normalized)).toEqual([
      'Unlabeled Tagline Line',
      'Unlabeled Role Line',
    ]);

    // Verify unknown heading was retained as a custom section candidate with warning
    expect(report.candidates.customSections).toHaveLength(1);
    expect(report.candidates.customSections[0]?.heading).toBe('CONFERENCE TALKS');
    expect(report.warnings.some((w) => w.includes('CONFERENCE TALKS'))).toBe(true);
  });
});
