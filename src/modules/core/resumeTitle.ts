export const MAX_RESUME_TITLE_LENGTH = 200;

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export type ResumeTitleValidation =
  { readonly ok: true; readonly title: string } | { readonly ok: false; readonly message: string };

/**
 * Validates a resume name typed by a person. Surrounding whitespace is trimmed; the rules mirror
 * `resumeDocumentSchema.title` (length, no control characters) and additionally require a
 * visible name so a resume can never be left blank in the list.
 */
export function validateResumeTitle(raw: string): ResumeTitleValidation {
  const title = raw.trim();
  if (title.length === 0) {
    return { ok: false, message: 'Enter a name for this resume.' };
  }
  if (title.length > MAX_RESUME_TITLE_LENGTH) {
    return {
      ok: false,
      message: `Use at most ${MAX_RESUME_TITLE_LENGTH} characters (currently ${title.length}).`,
    };
  }
  if (CONTROL_CHAR_PATTERN.test(title)) {
    return { ok: false, message: 'Remove line breaks and other control characters.' };
  }
  return { ok: true, title };
}
