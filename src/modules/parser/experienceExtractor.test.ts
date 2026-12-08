import { describe, expect, it } from 'vitest';
import { extractExperienceBlocks } from './experienceExtractor';
import { normalizeParsingCopy } from './normalize';

describe('extractExperienceBlocks', () => {
  it('extracts labeled employer, role, location, dates, and ordered bullets cleanly', () => {
    const doc = normalizeParsingCopy(
      [
        'Company: Acme Systems',
        'Role: Staff Engineer',
        'Location: Remote',
        'Dates: Jan 2022 - Present',
        '- Built local WebAssembly TeX pipeline',
        '- Reduced compile latency by 40%',
      ].join('\n'),
    );

    const result = extractExperienceBlocks(doc.lines);
    expect(result.warnings).toEqual([]);
    expect(result.unparsedLines).toEqual([]);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]).toEqual({
      company: 'Acme Systems',
      role: 'Staff Engineer',
      location: 'Remote',
      start: { year: 2022, month: 1 },
      current: true,
      bullets: [
        { text: 'Built local WebAssembly TeX pipeline', lineRange: { startLine: 5, endLine: 5 } },
        { text: 'Reduced compile latency by 40%', lineRange: { startLine: 6, endLine: 6 } },
      ],
      unparsedLines: [],
      lineRange: { startLine: 1, endLine: 6 },
    });
  });

  it('leaves unlabeled company/role blank, retains unparsed lines, and keeps bullets in exact order', () => {
    const doc = normalizeParsingCopy(
      [
        'Beta Labs — Principal Architect',
        '2019 - 2021',
        '• First bullet point',
        '* Second bullet point',
        '- Third bullet point',
      ].join('\n'),
    );

    const result = extractExperienceBlocks(doc.lines);
    expect(result.candidates).toHaveLength(1);
    const block = result.candidates[0];
    expect(block?.company).toBe('');
    expect(block?.role).toBe('');
    expect(block?.start).toEqual({ year: 2019 });
    expect(block?.end).toEqual({ year: 2021 });
    expect(block?.bullets.map((b) => b.text)).toEqual([
      'First bullet point',
      'Second bullet point',
      'Third bullet point',
    ]);
    expect(block?.unparsedLines.map((l) => l.normalized)).toEqual([
      'Beta Labs — Principal Architect',
    ]);
    expect(result.warnings).toHaveLength(1);
  });
});
