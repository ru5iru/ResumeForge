export const MAX_RAW_RESUME_TEXT_LENGTH = 100_000;

export type RawTextValidationResult =
  | {
      readonly ok: true;
      readonly length: number;
      readonly remaining: number;
      readonly lineCount: number;
    }
  | {
      readonly ok: false;
      readonly reason: 'empty' | 'too_long';
      readonly message: string;
      readonly length: number;
      readonly maxLength: number;
    };

export function countRawLines(rawText: string): number {
  if (rawText.length === 0) {
    return 0;
  }
  return rawText.split(/\r\n|\r|\n/).length;
}

/**
 * Validates raw pasted resume text without mutating or normalizing the original string.
 */
export function validateRawResumeText(
  rawText: string,
  maxLength: number = MAX_RAW_RESUME_TEXT_LENGTH,
): RawTextValidationResult {
  const length = rawText.length;

  if (length > maxLength) {
    return {
      ok: false,
      reason: 'too_long',
      message: `Raw resume text exceeds the ${maxLength.toLocaleString('en-US')}-character limit (${length.toLocaleString('en-US')} characters entered). Trim unused content before parsing.`,
      length,
      maxLength,
    };
  }

  if (rawText.trim().length === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: 'Paste or upload plain-text resume content to begin parsing.',
      length,
      maxLength,
    };
  }

  return {
    ok: true,
    length,
    remaining: maxLength - length,
    lineCount: countRawLines(rawText),
  };
}
