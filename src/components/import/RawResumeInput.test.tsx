import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MAX_RAW_RESUME_TEXT_LENGTH, RawResumeInput, validateRawResumeText } from './index';

describe('RawResumeInput and validateRawResumeText', () => {
  it('retains original text verbatim and escapes HTML without interpreting tags or scripts', () => {
    const hostileInput = '  <script>alert("xss")</script>\r\n<b>Alex Example</b> & Co.  ';
    const validation = validateRawResumeText(hostileInput);

    expect(validation).toEqual({
      ok: true,
      length: hostileInput.length,
      remaining: MAX_RAW_RESUME_TEXT_LENGTH - hostileInput.length,
      lineCount: 2,
    });

    const html = renderToStaticMarkup(
      <RawResumeInput value={hostileInput} onChange={vi.fn()} onClear={vi.fn()} />,
    );

    // Must never emit an executable <script> or <b> tag inside the rendered markup
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Alex Example</b>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;Alex Example&lt;/b&gt; &amp; Co.');
    expect(html).toContain('Clear text');
    expect(html).not.toContain('role="alert"');
  });

  it('rejects empty text and flags oversized text without silently truncating it', () => {
    const emptyResult = validateRawResumeText('   \n\t  ');
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.reason).toBe('empty');
    }

    const limit = 20;
    const oversized = 'A'.repeat(25);
    const overResult = validateRawResumeText(oversized, limit);
    expect(overResult.ok).toBe(false);
    if (!overResult.ok) {
      expect(overResult.reason).toBe('too_long');
      expect(overResult.length).toBe(25);
      expect(overResult.maxLength).toBe(20);
    }

    const html = renderToStaticMarkup(
      <RawResumeInput value={oversized} maxLength={limit} onChange={vi.fn()} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('25 / 20 characters');
    // Original 25-char value is retained in full (not silently truncated)
    expect(html).toContain(oversized);
  });
});
