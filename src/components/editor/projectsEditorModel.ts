import {
  createEmptyProjectEntry,
  createId,
  isSafeHttpUrl,
  projectsSectionSchema,
} from '../../modules/core';
import type { ProjectEntry } from '../../modules/core';
import { requireProjectTitle } from './entryValidation';

export const MAX_PROJECT_ENTRIES = 40;
export const MAX_PROJECT_LINKS = 10;
export const MAX_PROJECT_TECHNOLOGIES = 30;
export const MAX_PROJECT_BULLETS = 30;

export function getSafeProjectHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}

export function addProjectEntry(entries: readonly ProjectEntry[]): ProjectEntry[] {
  if (entries.length >= MAX_PROJECT_ENTRIES) {
    return [...entries];
  }
  return [...entries, createEmptyProjectEntry()];
}

export function removeProjectEntryById(
  entries: readonly ProjectEntry[],
  projectId: string,
): ProjectEntry[] {
  return entries.filter((entry) => entry.id !== projectId);
}

export function addProjectLink(
  entries: readonly ProjectEntry[],
  projectId: string,
  label = '',
  url = '',
): ProjectEntry[] {
  return entries.map((entry) => {
    if (entry.id !== projectId || entry.links.length >= MAX_PROJECT_LINKS) {
      return entry;
    }
    return {
      ...entry,
      links: [...entry.links, { id: createId(), label, url }],
    };
  });
}

export function addProjectTechnology(
  entries: readonly ProjectEntry[],
  projectId: string,
  text = '',
): ProjectEntry[] {
  return entries.map((entry) => {
    if (entry.id !== projectId || entry.technologies.length >= MAX_PROJECT_TECHNOLOGIES) {
      return entry;
    }
    return {
      ...entry,
      technologies: [...entry.technologies, { id: createId(), text }],
    };
  });
}

export function addProjectBullet(
  entries: readonly ProjectEntry[],
  projectId: string,
  text = '',
): ProjectEntry[] {
  return entries.map((entry) => {
    if (entry.id !== projectId || entry.bullets.length >= MAX_PROJECT_BULLETS) {
      return entry;
    }
    return {
      ...entry,
      bullets: [...entry.bullets, { id: createId(), text }],
    };
  });
}

export type ProjectsValidationResult =
  | { readonly ok: true; readonly projects: ProjectEntry[] }
  | { readonly ok: false; readonly error: string };

export function validateProjectsSection(
  entries: readonly ProjectEntry[],
): ProjectsValidationResult {
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    const titleError = requireProjectTitle(entry.title);
    if (titleError) {
      return {
        ok: false,
        error: `Project ${index + 1}: ${titleError}`,
      };
    }
  }

  const candidate = entries.map((entry) => {
    const description = entry.description?.trim() ?? '';
    const next: Record<string, unknown> = {
      id: entry.id,
      title: entry.title.trim(),
      links: entry.links.map((link) => ({
        id: link.id,
        label: link.label.trim(),
        url: link.url.trim(),
      })),
      technologies: entry.technologies.map((tech) => ({
        id: tech.id,
        text: tech.text.trim(),
      })),
      bullets: entry.bullets.map((bullet) => ({
        id: bullet.id,
        text: bullet.text.trim(),
      })),
    };
    if (description.length > 0) {
      next.description = description;
    }
    return next;
  });

  const parsed = projectsSectionSchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, projects: parsed.data };
  }

  return {
    ok: false,
    error: parsed.error.issues[0]?.message ?? 'Projects section contains invalid values.',
  };
}
