import type { ResumeDocument } from '../../modules/core';

export type ResumeSortKey = 'updated-desc' | 'updated-asc' | 'name-asc' | 'name-desc';

export const RESUME_SORT_OPTIONS: ReadonlyArray<{
  readonly value: ResumeSortKey;
  readonly label: string;
}> = [
  { value: 'updated-desc', label: 'Recently updated' },
  { value: 'updated-asc', label: 'Least recently updated' },
  { value: 'name-asc', label: 'Name A to Z' },
  { value: 'name-desc', label: 'Name Z to A' },
];

/** The search box and sort control only help once there is more than one resume to choose from. */
export const MIN_RESUMES_FOR_FILTERING = 2;

function compareStringsAsc(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareByUpdatedDesc(a: ResumeDocument, b: ResumeDocument): number {
  return (
    compareStringsAsc(b.updatedAt, a.updatedAt) ||
    compareStringsAsc(b.createdAt, a.createdAt) ||
    compareStringsAsc(a.id, b.id)
  );
}

function compareNames(a: ResumeDocument, b: ResumeDocument): number {
  return (
    a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }) ||
    compareStringsAsc(a.id, b.id)
  );
}

export function filterAndSortResumes(
  resumes: ReadonlyArray<ResumeDocument>,
  query: string,
  sort: ResumeSortKey,
): ResumeDocument[] {
  const needle = query.trim().toLocaleLowerCase();
  const matches =
    needle === ''
      ? [...resumes]
      : resumes.filter((resume) => resume.title.toLocaleLowerCase().includes(needle));

  switch (sort) {
    case 'updated-asc':
      return matches.sort((a, b) => -compareByUpdatedDesc(a, b));
    case 'name-asc':
      return matches.sort(compareNames);
    case 'name-desc':
      return matches.sort((a, b) => -compareNames(a, b));
    default:
      return matches.sort(compareByUpdatedDesc);
  }
}

/** Formats a stored UTC timestamp in the viewer's own time zone and locale. */
export function formatLocalTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
