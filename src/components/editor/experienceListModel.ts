import { createEmptyExperienceEntry, formatPartialDate } from '../../modules/core';
import type { ExperienceEntry } from '../../modules/core';

export const MAX_EXPERIENCE_ENTRIES = 50;

export function addExperienceRole(entries: readonly ExperienceEntry[]): ExperienceEntry[] {
  if (entries.length >= MAX_EXPERIENCE_ENTRIES) {
    return [...entries];
  }
  return [...entries, createEmptyExperienceEntry()];
}

export function removeExperienceRoleById(
  entries: readonly ExperienceEntry[],
  id: string,
): ExperienceEntry[] {
  return entries.filter((entry) => entry.id !== id);
}

export function formatExperienceCardTitle(entry: ExperienceEntry, index: number): string {
  const role = entry.role.trim();
  const company = entry.company.trim();
  if (role && company) {
    return `${role} — ${company}`;
  }
  if (role) {
    return role;
  }
  if (company) {
    return company;
  }
  return `Role ${index + 1}`;
}

export function formatExperienceDateSummary(entry: ExperienceEntry): string | null {
  const startLabel = entry.start ? formatPartialDate(entry.start) : null;
  const endLabel = entry.current ? 'Present' : entry.end ? formatPartialDate(entry.end) : null;
  if (startLabel && endLabel) {
    return `${startLabel} – ${endLabel}`;
  }
  if (startLabel) {
    return startLabel;
  }
  if (endLabel) {
    return endLabel;
  }
  return null;
}
