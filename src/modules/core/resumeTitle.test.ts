import { describe, expect, it } from 'vitest';
import { MAX_RESUME_TITLE_LENGTH, validateResumeTitle } from './resumeTitle';

describe('validateResumeTitle (RF-206)', () => {
  it('trims and accepts a normal or Unicode name', () => {
    expect(validateResumeTitle('  José Müller — Backend  ')).toEqual({
      ok: true,
      title: 'José Müller — Backend',
    });
  });

  it('rejects empty and whitespace-only names', () => {
    for (const raw of ['', '   ', '\t ']) {
      const result = validateResumeTitle(raw);
      expect(result.ok).toBe(false);
    }
  });

  it('rejects control characters, including pasted line breaks', () => {
    const result = validateResumeTitle('Line one\nLine two');
    expect(result).toEqual({
      ok: false,
      message: 'Remove line breaks and other control characters.',
    });
  });

  it('enforces the 200 character limit after trimming', () => {
    expect(validateResumeTitle('a'.repeat(MAX_RESUME_TITLE_LENGTH)).ok).toBe(true);
    const tooLong = validateResumeTitle(` ${'a'.repeat(MAX_RESUME_TITLE_LENGTH + 1)} `);
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.message).toContain('201');
  });
});
