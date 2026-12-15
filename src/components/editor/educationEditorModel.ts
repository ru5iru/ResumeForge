import { createEmptyEducationEntry, educationEntrySchema } from '../../modules/core';
import type { EducationEntry } from '../../modules/core';
import { requireEducationInstitution } from './entryValidation';
import { parsePartialDateInputs, partialDateToStrings } from './partialDateInput';

export const MAX_EDUCATION_ENTRIES = 30;

export interface EducationFormRow {
  readonly id: string;
  readonly institution: string;
  readonly qualification: string;
  readonly field: string;
  readonly startYear: string;
  readonly startMonth: string;
  readonly endYear: string;
  readonly endMonth: string;
  readonly grade: string;
}

export interface EducationRowFieldErrors {
  readonly institution?: string;
  readonly qualification?: string;
  readonly field?: string;
  readonly start?: string;
  readonly end?: string;
  readonly grade?: string;
  readonly root?: string;
}

export type EducationRowValidationResult =
  | { readonly ok: true; readonly entry: EducationEntry }
  | { readonly ok: false; readonly fieldErrors: EducationRowFieldErrors };

export type EducationListValidationResult =
  | { readonly ok: true; readonly entries: EducationEntry[] }
  | { readonly ok: false; readonly rowErrors: Readonly<Record<number, EducationRowFieldErrors>> };

export function educationEntryToFormRow(entry: EducationEntry): EducationFormRow {
  const start = partialDateToStrings(entry.start);
  const end = partialDateToStrings(entry.end);
  return {
    id: entry.id,
    institution: entry.institution,
    qualification: entry.qualification,
    field: entry.field ?? '',
    startYear: start.year,
    startMonth: start.month,
    endYear: end.year,
    endMonth: end.month,
    grade: entry.grade ?? '',
  };
}

export function addEducationEntry(entries: readonly EducationEntry[]): EducationEntry[] {
  if (entries.length >= MAX_EDUCATION_ENTRIES) {
    return [...entries];
  }
  return [...entries, createEmptyEducationEntry()];
}

export function removeEducationEntryById(
  entries: readonly EducationEntry[],
  id: string,
): EducationEntry[] {
  return entries.filter((entry) => entry.id !== id);
}

export function validateAndNormalizeEducationRow(
  row: EducationFormRow,
): EducationRowValidationResult {
  const institutionRequiredError = requireEducationInstitution(row.institution);
  if (institutionRequiredError) {
    return {
      ok: false,
      fieldErrors: {
        institution: institutionRequiredError,
      },
    };
  }

  const startParsed = parsePartialDateInputs(row.startYear, row.startMonth, 'Start');
  const endParsed = parsePartialDateInputs(row.endYear, row.endMonth, 'End');

  if (!startParsed.ok || !endParsed.ok) {
    return {
      ok: false,
      fieldErrors: {
        ...(!startParsed.ok ? { start: startParsed.error } : {}),
        ...(!endParsed.ok ? { end: endParsed.error } : {}),
      },
    };
  }

  const field = row.field.trim();
  const grade = row.grade.trim();
  const candidate: Record<string, unknown> = {
    id: row.id,
    institution: row.institution.trim(),
    qualification: row.qualification.trim(),
  };

  if (field.length > 0) {
    candidate.field = field;
  }
  if (startParsed.value !== undefined) {
    candidate.start = startParsed.value;
  }
  if (endParsed.value !== undefined) {
    candidate.end = endParsed.value;
  }
  if (grade.length > 0) {
    candidate.grade = grade;
  }

  const parsed = educationEntrySchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, entry: parsed.data };
  }

  let institutionError: string | undefined;
  let qualificationError: string | undefined;
  let fieldError: string | undefined;
  let startError: string | undefined;
  let endError: string | undefined;
  let gradeError: string | undefined;
  let rootError: string | undefined;

  for (const issue of parsed.error.issues) {
    const head = issue.path[0];
    if (head === 'institution' && !institutionError) {
      institutionError = issue.message;
    } else if (head === 'qualification' && !qualificationError) {
      qualificationError = issue.message;
    } else if (head === 'field' && !fieldError) {
      fieldError = issue.message;
    } else if (head === 'start' && !startError) {
      startError = issue.message;
    } else if (head === 'end' && !endError) {
      endError = issue.message;
    } else if (head === 'grade' && !gradeError) {
      gradeError = issue.message;
    } else if (!rootError) {
      rootError = issue.message;
    }
  }

  return {
    ok: false,
    fieldErrors: {
      ...(institutionError ? { institution: institutionError } : {}),
      ...(qualificationError ? { qualification: qualificationError } : {}),
      ...(fieldError ? { field: fieldError } : {}),
      ...(startError ? { start: startError } : {}),
      ...(endError ? { end: endError } : {}),
      ...(gradeError ? { grade: gradeError } : {}),
      ...(rootError ? { root: rootError } : {}),
    },
  };
}

export function validateAndNormalizeEducationRows(
  rows: readonly EducationFormRow[],
): EducationListValidationResult {
  const entries: EducationEntry[] = [];
  const rowErrors: Record<number, EducationRowFieldErrors> = {};

  rows.forEach((row, index) => {
    const result = validateAndNormalizeEducationRow(row);
    if (result.ok) {
      entries.push(result.entry);
    } else {
      rowErrors[index] = result.fieldErrors;
    }
  });

  if (Object.keys(rowErrors).length > 0) {
    return { ok: false, rowErrors };
  }

  return { ok: true, entries };
}
