import { experienceEntrySchema } from '../../modules/core';
import type { ExperienceEntry } from '../../modules/core';
import { requireExperienceCompanyOrRole } from './entryValidation';
import { parsePartialDateInputs, partialDateToStrings } from './partialDateInput';

export interface ExperienceDetailFormValues {
  company: string;
  role: string;
  location: string;
  startYear: string;
  startMonth: string;
  endYear: string;
  endMonth: string;
  current: boolean;
}

export interface ExperienceDetailFieldErrors {
  readonly company?: string;
  readonly role?: string;
  readonly location?: string;
  readonly start?: string;
  readonly end?: string;
  readonly root?: string;
}

export type ExperienceDetailValidationResult =
  | { readonly ok: true; readonly entry: ExperienceEntry }
  | { readonly ok: false; readonly fieldErrors: ExperienceDetailFieldErrors };

export function experienceEntryToDetailValues(entry: ExperienceEntry): ExperienceDetailFormValues {
  const start = partialDateToStrings(entry.start);
  const end = partialDateToStrings(entry.end);
  return {
    company: entry.company,
    role: entry.role,
    location: entry.location ?? '',
    startYear: start.year,
    startMonth: start.month,
    endYear: end.year,
    endMonth: end.month,
    current: entry.current,
  };
}

export function validateAndNormalizeExperienceDetail(
  existingEntry: ExperienceEntry,
  values: ExperienceDetailFormValues,
): ExperienceDetailValidationResult {
  const requiredError = requireExperienceCompanyOrRole(values.company, values.role);
  if (requiredError) {
    return {
      ok: false,
      fieldErrors: requiredError,
    };
  }

  const startParsed = parsePartialDateInputs(values.startYear, values.startMonth, 'Start');
  const endParsed = parsePartialDateInputs(values.endYear, values.endMonth, 'End');

  if (!startParsed.ok || !endParsed.ok) {
    return {
      ok: false,
      fieldErrors: {
        ...(!startParsed.ok ? { start: startParsed.error } : {}),
        ...(!endParsed.ok ? { end: endParsed.error } : {}),
      },
    };
  }

  const location = values.location.trim();
  const candidate: Record<string, unknown> = {
    id: existingEntry.id,
    company: values.company.trim(),
    role: values.role.trim(),
    current: values.current,
    bullets: existingEntry.bullets,
  };

  if (location.length > 0) {
    candidate.location = location;
  }
  if (startParsed.value !== undefined) {
    candidate.start = startParsed.value;
  }
  if (endParsed.value !== undefined) {
    candidate.end = endParsed.value;
  }

  const parsed = experienceEntrySchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, entry: parsed.data };
  }

  let companyError: string | undefined;
  let roleError: string | undefined;
  let locationError: string | undefined;
  let startError: string | undefined;
  let endError: string | undefined;
  let rootError: string | undefined;

  for (const issue of parsed.error.issues) {
    const head = issue.path[0];
    if (head === 'company' && !companyError) {
      companyError = issue.message;
    } else if (head === 'role' && !roleError) {
      roleError = issue.message;
    } else if (head === 'location' && !locationError) {
      locationError = issue.message;
    } else if (head === 'start' && !startError) {
      startError = issue.message;
    } else if (head === 'end' && !endError) {
      endError = issue.message;
    } else if (!rootError) {
      rootError = issue.message;
    }
  }

  return {
    ok: false,
    fieldErrors: {
      ...(companyError ? { company: companyError } : {}),
      ...(roleError ? { role: roleError } : {}),
      ...(locationError ? { location: locationError } : {}),
      ...(startError ? { start: startError } : {}),
      ...(endError ? { end: endError } : {}),
      ...(rootError ? { root: rootError } : {}),
    },
  };
}
