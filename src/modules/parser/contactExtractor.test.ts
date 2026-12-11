import { describe, expect, it } from 'vitest';
import { extractContacts } from './contactExtractor';
import { normalizeParsingCopy } from './normalize';

describe('extractContacts', () => {
  it('extracts multiple email, phone, and safe URL candidates with exact line ranges and no country inference', () => {
    const doc = normalizeParsingCopy(
      [
        'Email: alex.work@example.invalid | personal: mailto:alex.home@example.invalid',
        'Phone: (555) 010-1234 / +44 20 7946 0199',
        'Links: https://github.com/alex-example, https://example.invalid/portfolio.',
      ].join('\n'),
    );

    const result = extractContacts(doc.lines);

    expect(result.emails).toEqual([
      { value: 'alex.work@example.invalid', lineRange: { startLine: 1, endLine: 1 } },
      { value: 'alex.home@example.invalid', lineRange: { startLine: 1, endLine: 1 } },
    ]);

    // Phone numbers preserved verbatim without prepending an inferred country code
    expect(result.phones).toEqual([
      { value: '(555) 010-1234', lineRange: { startLine: 2, endLine: 2 } },
      { value: '+44 20 7946 0199', lineRange: { startLine: 2, endLine: 2 } },
    ]);
    expect(result.phones[0]?.value.startsWith('+1')).toBe(false);

    expect(result.urls).toEqual([
      { value: 'https://github.com/alex-example', lineRange: { startLine: 3, endLine: 3 } },
      { value: 'https://example.invalid/portfolio', lineRange: { startLine: 3, endLine: 3 } },
    ]);

    // Multiple candidates surface explicit review warnings
    expect(result.warnings).toHaveLength(2);
  });

  it('rejects unsafe URL schemes and ignores date ranges as phone numbers', () => {
    const doc = normalizeParsingCopy(
      [
        'Links: javascript:alert(1) data:text/html,hi file:///etc/passwd https://safe.example.invalid/ok',
        'Experience: 2020 - 2024 · Published 2023-05-14',
      ].join('\n'),
    );

    const result = extractContacts(doc.lines);

    expect(result.urls).toEqual([
      { value: 'https://safe.example.invalid/ok', lineRange: { startLine: 1, endLine: 1 } },
    ]);
    expect(result.phones).toEqual([]);
    expect(result.warnings.filter((w) => w.includes('unsafe URL scheme'))).toHaveLength(3);
  });

  it('extracts explicitly labeled locations and never guesses unlabeled lines', () => {
    const doc = normalizeParsingCopy(
      ['Location: San Francisco, CA', 'Seattle, WA (unlabeled line)'].join('\n'),
    );

    const result = extractContacts(doc.lines);
    expect(result.locations).toEqual([
      { value: 'San Francisco, CA', lineRange: { startLine: 1, endLine: 1 } },
    ]);
  });
});
