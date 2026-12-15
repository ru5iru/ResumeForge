import {
  certificationEntrySchema,
  createEmptyCertificationEntry,
  isSafeHttpUrl,
} from '../../modules/core';
import type { CertificationEntry } from '../../modules/core';
import { requireCertificationName } from './entryValidation';
import { parsePartialDateInputs, partialDateToStrings } from './partialDateInput';

export const MAX_CERTIFICATION_ENTRIES = 40;

export interface CertificationFormRow {
  readonly id: string;
  readonly name: string;
  readonly issuer: string;
  readonly issuedYear: string;
  readonly issuedMonth: string;
  readonly expiresYear: string;
  readonly expiresMonth: string;
  readonly url: string;
}

export interface CertificationRowFieldErrors {
  readonly name?: string;
  readonly issuer?: string;
  readonly issued?: string;
  readonly expires?: string;
  readonly url?: string;
  readonly root?: string;
}

export type CertificationListValidationResult =
  | { readonly ok: true; readonly entries: CertificationEntry[] }
  | {
      readonly ok: false;
      readonly rowErrors: Readonly<Record<number, CertificationRowFieldErrors>>;
    };

export function certificationEntryToFormRow(entry: CertificationEntry): CertificationFormRow {
  const issued = partialDateToStrings(entry.issued);
  const expires = partialDateToStrings(entry.expires);
  return {
    id: entry.id,
    name: entry.name,
    issuer: entry.issuer ?? '',
    issuedYear: issued.year,
    issuedMonth: issued.month,
    expiresYear: expires.year,
    expiresMonth: expires.month,
    url: entry.url ?? '',
  };
}

export function getSafeCertificationHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}

export function createEmptyCertificationRow(): CertificationFormRow {
  return certificationEntryToFormRow(createEmptyCertificationEntry());
}

export function validateAndNormalizeCertificationRows(
  rows: readonly CertificationFormRow[],
): CertificationListValidationResult {
  const entries: CertificationEntry[] = [];
  const rowErrors: Record<number, CertificationRowFieldErrors> = {};

  rows.forEach((row, index) => {
    const nameRequiredError = requireCertificationName(row.name);
    if (nameRequiredError) {
      rowErrors[index] = { name: nameRequiredError };
      return;
    }

    const issuedParsed = parsePartialDateInputs(row.issuedYear, row.issuedMonth, 'Issued');
    const expiresParsed = parsePartialDateInputs(row.expiresYear, row.expiresMonth, 'Expiration');

    if (!issuedParsed.ok || !expiresParsed.ok) {
      rowErrors[index] = {
        ...(!issuedParsed.ok ? { issued: issuedParsed.error } : {}),
        ...(!expiresParsed.ok ? { expires: expiresParsed.error } : {}),
      };
      return;
    }

    const issuer = row.issuer.trim();
    const url = row.url.trim();
    const candidate: Record<string, unknown> = {
      id: row.id,
      name: row.name.trim(),
    };
    if (issuer.length > 0) {
      candidate.issuer = issuer;
    }
    if (issuedParsed.value !== undefined) {
      candidate.issued = issuedParsed.value;
    }
    if (expiresParsed.value !== undefined) {
      candidate.expires = expiresParsed.value;
    }
    if (url.length > 0) {
      candidate.url = url;
    }

    const parsed = certificationEntrySchema.safeParse(candidate);
    if (parsed.success) {
      entries.push(parsed.data);
      return;
    }

    let nameError: string | undefined;
    let issuerError: string | undefined;
    let issuedError: string | undefined;
    let expiresError: string | undefined;
    let urlError: string | undefined;
    let rootError: string | undefined;

    for (const issue of parsed.error.issues) {
      const head = issue.path[0];
      if (head === 'name' && !nameError) {
        nameError = issue.message;
      } else if (head === 'issuer' && !issuerError) {
        issuerError = issue.message;
      } else if (head === 'issued' && !issuedError) {
        issuedError = issue.message;
      } else if (head === 'expires' && !expiresError) {
        expiresError = issue.message;
      } else if (head === 'url' && !urlError) {
        urlError = issue.message;
      } else if (!rootError) {
        rootError = issue.message;
      }
    }

    rowErrors[index] = {
      ...(nameError ? { name: nameError } : {}),
      ...(issuerError ? { issuer: issuerError } : {}),
      ...(issuedError ? { issued: issuedError } : {}),
      ...(expiresError ? { expires: expiresError } : {}),
      ...(urlError ? { url: urlError } : {}),
      ...(rootError ? { root: rootError } : {}),
    };
  });

  if (Object.keys(rowErrors).length > 0) {
    return { ok: false, rowErrors };
  }

  return { ok: true, entries };
}
