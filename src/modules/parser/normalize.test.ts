import { describe, expect, it } from 'vitest';
import { normalizeParsingCopy, PARSER_RULES_VERSION } from './normalize';

describe('normalizeParsingCopy', () => {
  it('preserves rawText verbatim while mapping CRLF, LF, and CR lines to exact source offsets', () => {
    const raw =
      '  Name:\tAlex\u00A0\u00A0Example  \r\n\u200B\r\nEXPERIENCE   \r  Senior\tEngineer  \n';
    const doc = normalizeParsingCopy(raw);

    expect(doc.rulesVersion).toBe(PARSER_RULES_VERSION);
    // Original raw text is never mutated
    expect(doc.rawText).toBe(raw);

    expect(doc.lines).toHaveLength(5);
    expect(doc.lines.map((l) => l.normalized)).toEqual([
      'Name: Alex Example',
      '',
      'EXPERIENCE',
      'Senior Engineer',
      '',
    ]);
    expect(doc.lines.map((l) => l.isBlank)).toEqual([false, true, false, false, true]);

    // Every mapped offset must slice back to the exact original raw line
    for (const line of doc.lines) {
      expect(doc.rawText.slice(line.startOffset, line.endOffset)).toBe(line.raw);
    }

    expect(doc.lines[0]?.lineNumber).toBe(1);
    expect(doc.lines[2]?.lineNumber).toBe(3);
    expect(doc.lines[3]?.lineNumber).toBe(4);
  });

  it('handles empty input deterministically with zero lines', () => {
    const doc = normalizeParsingCopy('');
    expect(doc.rawText).toBe('');
    expect(doc.normalizedText).toBe('');
    expect(doc.lines).toEqual([]);
  });
});
