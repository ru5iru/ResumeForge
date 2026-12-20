import { describe, expect, it } from 'vitest';
import type { ExtractedPdfText } from './pdfTextExtractor';
import {
  normalizeExtractedPdfPages,
  normalizeExtractedText,
  normalizeForTokenMatch,
} from './textNormalizer';

describe('textNormalizer (RF-117)', () => {
  it('expands typographic ligatures and normalizes Unicode/whitespace/line-breaks cleanly', () => {
    const raw =
      'Pro\uFB01le & Work\uFB02ow\r\nO\uFB03ce e\uFB03ciency\u00A0\u00A0and o\uFB04ine   support\n\n\n' +
      'dis-\ntributed\u00AD sys\u200Btems with \u201Csmart\u201D \u2018quotes\u2019';

    const normalized = normalizeExtractedText(raw);
    expect(normalized).toContain('Profile & Workflow');
    expect(normalized).toContain('Office efficiency and offline support');
    expect(normalized).toContain('distributed systems with "smart" \'quotes\'');
    expect(normalized).not.toContain('\r');
    expect(normalized).not.toContain('\n\n\n');
    expect(normalizeExtractedText('Type-\nScript and Tech-\nStack9')).toBe(
      'TypeScript and TechStack9',
    );
  });

  it('preserves special technical and contact characters (C++, C#, @, %, &, +, -, /, $, accents)', () => {
    const raw =
      'C++ / C# · ada@example.com · +1-555-0100 · $1.2M ARR · 99.95% uptime · R&D · Résumé · full-stack';
    const normalized = normalizeExtractedText(raw);

    expect(normalized).toContain('C++');
    expect(normalized).toContain('C#');
    expect(normalized).toContain('ada@example.com');
    expect(normalized).toContain('+1-555-0100');
    expect(normalized).toContain('$1.2M ARR');
    expect(normalized).toContain('99.95%');
    expect(normalized).toContain('R&D');
    expect(normalized).toContain('Résumé');
    expect(normalized).toContain('full-stack');

    const matchText = normalizeForTokenMatch('C++\n99.95%   R&D\n\nPro\uFB01le');
    expect(matchText).toBe('c++ 99.95% r&d profile');
  });

  it('normalizes multi-page ExtractedPdfText page-by-page', () => {
    const extracted: ExtractedPdfText = {
      pageCount: 2,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          items: [],
          text: 'Pro\uFB01le\r\nC++   Engineer',
        },
        {
          pageNumber: 2,
          width: 612,
          height: 792,
          items: [],
          text: 'O\uFB04ine-\nfirst   PWA',
        },
      ],
      fullText: 'Pro\uFB01le\r\nC++   Engineer\n\nO\uFB04ine-\nfirst   PWA',
      totalNonWhitespaceChars: 30,
    };

    const normalized = normalizeExtractedPdfPages(extracted);
    expect(normalized.pageCount).toBe(2);
    expect(normalized.pages[0]?.text).toBe('Profile\nC++ Engineer');
    expect(normalized.pages[1]?.text).toBe('Offlinefirst PWA');
    expect(normalized.fullMatchText).toContain('profile c++ engineer');
  });
});
