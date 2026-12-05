import { z } from 'zod';
import { bulletItemSchema } from './experience';
import { createId, entityIdSchema } from './ids';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export function isSafeHttpUrl(value: string): boolean {
  if (value.length === 0 || value.length > 2048 || CONTROL_CHAR_PATTERN.test(value)) {
    return false;
  }
  if (value.trim() !== value) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return (
    (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.length > 0
  );
}

export const safeHttpUrlSchema = z
  .string()
  .refine(isSafeHttpUrl, 'Must be a valid https or http URL');

export const projectLinkSchema = z
  .object({
    id: entityIdSchema,
    label: z
      .string()
      .max(120, 'Project link label must be at most 120 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Project link label cannot contain control characters',
      ),
    url: safeHttpUrlSchema,
  })
  .strict();

export type ProjectLink = z.infer<typeof projectLinkSchema>;

export const projectTechnologySchema = z
  .object({
    id: entityIdSchema,
    text: z
      .string()
      .max(80, 'Technology name must be at most 80 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Technology name cannot contain control characters',
      ),
  })
  .strict();

export type ProjectTechnology = z.infer<typeof projectTechnologySchema>;

export const projectEntrySchema = z
  .object({
    id: entityIdSchema,
    title: z
      .string()
      .max(200, 'Project title must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Project title cannot contain control characters',
      ),
    description: z
      .string()
      .max(1000, 'Project description must be at most 1000 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Project description cannot contain control characters',
      )
      .optional(),
    links: z.array(projectLinkSchema).max(10, 'At most 10 links per project').default([]),
    technologies: z
      .array(projectTechnologySchema)
      .max(30, 'At most 30 technologies per project')
      .default([]),
    bullets: z.array(bulletItemSchema).max(30, 'At most 30 bullets per project').default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    const checkUnique = (
      items: ReadonlyArray<{ id: string }>,
      field: 'links' | 'technologies' | 'bullets',
      label: string,
    ) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.id)) {
          ctx.addIssue({
            code: 'custom',
            path: [field, index, 'id'],
            message: `${label} IDs must be unique within a project`,
          });
        }
        seen.add(item.id);
      });
    };

    checkUnique(value.links, 'links', 'Project link');
    checkUnique(value.technologies, 'technologies', 'Technology');
    checkUnique(value.bullets, 'bullets', 'Project bullet');
  });

export type ProjectEntry = z.infer<typeof projectEntrySchema>;

export const projectsSectionSchema = z
  .array(projectEntrySchema)
  .max(40, 'At most 40 project entries allowed')
  .superRefine((entries, ctx) => {
    const seenIds = new Set<string>();
    entries.forEach((entry, index) => {
      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Project entry IDs must be unique',
        });
      }
      seenIds.add(entry.id);
    });
  });

export type ProjectsSection = z.infer<typeof projectsSectionSchema>;

export function createEmptyProjectEntry(): ProjectEntry {
  return {
    id: createId(),
    title: '',
    links: [],
    technologies: [],
    bullets: [],
  };
}
