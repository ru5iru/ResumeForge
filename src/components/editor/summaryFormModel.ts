import { resumeDocumentBaseSchema } from '../../modules/core';

export const MAX_SUMMARY_LENGTH = 5000;

export interface SummaryFormValues {
  summary: string;
}

export type SummaryFormValidationResult =
  | { readonly ok: true; readonly summary: string | undefined }
  | { readonly ok: false; readonly error: string };

export function normalizeSummaryForSave(raw: string): string | undefined {
  const normalizedLineEndings = raw.replace(/\r\n?/g, '\n');
  if (normalizedLineEndings.trim().length === 0) {
    return undefined;
  }
  return normalizedLineEndings;
}

export function validateSummaryForm(values: SummaryFormValues): SummaryFormValidationResult {
  const normalized = normalizeSummaryForSave(values.summary);
  if (normalized === undefined) {
    return { ok: true, summary: undefined };
  }

  const parsed = resumeDocumentBaseSchema.shape.summary.safeParse(normalized);
  if (parsed.success) {
    return { ok: true, summary: parsed.data };
  }

  return {
    ok: false,
    error: parsed.error.issues[0]?.message ?? 'Summary is invalid.',
  };
}
