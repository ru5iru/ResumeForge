import { describe, expect, it } from 'vitest';
import {
  extractCertifications,
  extractOptionalListEntries,
  extractSummaryCandidate,
} from './extrasExtractor';
import { normalizeParsingCopy } from './normalize';

describe('extractCertifications, extractOptionalListEntries, and extractSummaryCandidate', () => {
  it('extracts explicitly labeled certification fields and safe URL accurately', () => {
    const doc = normalizeParsingCopy(
      [
        'Certification: Certified Kubernetes Administrator',
        'Issuer: CNCF',
        'Issued: May 2023',
        'Expires: May 2026',
        'URL: https://example.invalid/cert/123',
      ].join('\n'),
    );

    const result = extractCertifications(doc.lines);
    expect(result.warnings).toEqual([]);
    expect(result.unparsedLines).toEqual([]);
    expect(result.candidates).toEqual([
      {
        name: 'Certified Kubernetes Administrator',
        issuer: 'CNCF',
        issued: { year: 2023, month: 5 },
        expires: { year: 2026, month: 5 },
        url: 'https://example.invalid/cert/123',
        unparsedLines: [],
        lineRange: { startLine: 1, endLine: 5 },
      },
    ]);
  });

  it('makes zero issuer/date guesses on unlabeled lines and retains unparsed lines with warnings', () => {
    const doc = normalizeParsingCopy(
      ['AWS Solutions Architect - Amazon - 2022', 'URL: javascript:alert(1)'].join('\n'),
    );

    const result = extractCertifications(doc.lines);
    expect(result.candidates).toHaveLength(1);
    const cert = result.candidates[0];
    expect(cert?.name).toBe('');
    expect(cert?.issuer).toBeUndefined();
    expect(cert?.issued).toBeUndefined();
    expect(cert?.url).toBeUndefined();
    expect(cert?.unparsedLines.map((l) => l.normalized)).toEqual([
      'AWS Solutions Architect - Amazon - 2022',
      'URL: javascript:alert(1)',
    ]);
    expect(result.warnings).toHaveLength(2);
  });

  it('extracts optional section list entries and summary blocks with exact line ranges', () => {
    const listDoc = normalizeParsingCopy('- English (Native)\n• German (B2)\n\nFrench (A2)');
    expect(extractOptionalListEntries(listDoc.lines)).toEqual([
      { text: 'English (Native)', lineRange: { startLine: 1, endLine: 1 } },
      { text: 'German (B2)', lineRange: { startLine: 2, endLine: 2 } },
      { text: 'French (A2)', lineRange: { startLine: 4, endLine: 4 } },
    ]);

    const summaryDoc = normalizeParsingCopy(
      '\nLocal-first systems engineer.\nFocused on reliability.\n',
    );
    expect(extractSummaryCandidate(summaryDoc.lines)).toEqual({
      text: 'Local-first systems engineer.\nFocused on reliability.',
      lineRange: { startLine: 2, endLine: 3 },
    });
  });
});
