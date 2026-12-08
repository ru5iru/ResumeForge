import { describe, expect, it } from 'vitest';
import { detectSections } from './headings';
import { extractLabeledName } from './nameExtractor';
import { normalizeParsingCopy } from './normalize';

describe('extractLabeledName', () => {
  it('extracts explicitly labeled name with exact 1-based source line range', () => {
    const doc = normalizeParsingCopy(
      ['Full Name: Renée Example', 'Email: renee@example.invalid', '', 'EXPERIENCE'].join('\n'),
    );
    const { headerLines } = detectSections(doc);
    const result = extractLabeledName(headerLines);

    expect(result.candidates).toEqual([
      {
        value: 'Renée Example',
        label: 'Full Name',
        lineRange: { startLine: 1, endLine: 1 },
      },
    ]);
    expect(result.reviewLines.map((l) => l.lineNumber)).toEqual([2]);
    expect(result.warnings).toEqual([]);
  });

  it('never guesses unlabeled ambiguous header lines and retains them for manual review', () => {
    const doc = normalizeParsingCopy(
      ['Alex Example', 'Staff Systems Engineer', 'alex@example.invalid', '', 'SKILLS'].join('\n'),
    );
    const { headerLines } = detectSections(doc);
    const result = extractLabeledName(headerLines);

    expect(result.candidates).toEqual([]);
    expect(result.reviewLines.map((l) => l.normalized)).toEqual([
      'Alex Example',
      'Staff Systems Engineer',
      'alex@example.invalid',
    ]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('not guessed');
  });

  it('retains multiple explicit name labels with ambiguity warning and rejects email-like name values', () => {
    const doc = normalizeParsingCopy(
      [
        'Name: Alex Example',
        'Candidate Name: Jordan Patel',
        'Name: not-a-name@example.invalid',
      ].join('\n'),
    );
    const result = extractLabeledName(doc.lines);

    expect(result.candidates).toHaveLength(2);
    expect(result.candidates.map((c) => c.value)).toEqual(['Alex Example', 'Jordan Patel']);
    expect(result.reviewLines.map((l) => l.lineNumber)).toEqual([3]);
    expect(result.warnings).toHaveLength(2);
  });
});
