import { describe, expect, it } from 'vitest';
import { encodeSafeLatexUrl, renderSafeHyperlink } from './hyperlink';

describe('encodeSafeLatexUrl & renderSafeHyperlink (RF-086)', () => {
  it('renders approved https, http, and mailto URLs and safely encodes percent and hash', () => {
    const withPercentAndHash = renderSafeHyperlink(
      'https://example.invalid/docs/resume%20v1#section-2',
      'Portfolio & Notes #1',
    );
    expect(withPercentAndHash).toEqual({
      ok: true,
      latex:
        '\\href{https://example.invalid/docs/resume\\%20v1\\#section-2}{Portfolio \\& Notes \\#1}',
    });

    const mailto = renderSafeHyperlink('mailto:jordan@example.invalid', 'jordan@example.invalid');
    expect(mailto).toEqual({
      ok: true,
      latex: '\\href{mailto:jordan@example.invalid}{jordan@example.invalid}',
    });

    const mailtoDisallowed = encodeSafeLatexUrl('mailto:jordan@example.invalid', {
      allowMailto: false,
    });
    expect(mailtoDisallowed.ok).toBe(false);
  });

  it('rejects unapproved schemes, raw braces, and LaTeX control sequences', () => {
    const cases = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'https://example.invalid/a}{\\write18{id}',
      'https://example.invalid/path\\command',
      'https://example.invalid/path{brace}',
      'https://example.invalid/has space',
    ];

    for (const badUrl of cases) {
      const rendered = renderSafeHyperlink(badUrl, 'Label');
      expect(rendered.ok).toBe(false);
      if (!rendered.ok) {
        expect(rendered.fallbackText).toBe('Label');
      }
    }
  });
});
