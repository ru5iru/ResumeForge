import { z } from 'zod';
import { bulletItemSchema } from './experience';
import type { BulletItem } from './experience';
import { createId, entityIdSchema } from './ids';
import type { EntityId } from './ids';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

function createUniqueItemListSchema(label: string, maxItems: number) {
  return z
    .array(bulletItemSchema)
    .max(maxItems, `At most ${maxItems} ${label} entries allowed`)
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.id)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'id'],
            message: `${label} entry IDs must be unique`,
          });
        }
        seen.add(item.id);
      });
    });
}

export const achievementsSectionSchema = createUniqueItemListSchema('Achievement', 40);
export type AchievementsSection = z.infer<typeof achievementsSectionSchema>;

export const languagesSectionSchema = createUniqueItemListSchema('Language', 40);
export type LanguagesSection = z.infer<typeof languagesSectionSchema>;

export const publicationsSectionSchema = createUniqueItemListSchema('Publication', 40);
export type PublicationsSection = z.infer<typeof publicationsSectionSchema>;

export const customSectionSchema = z
  .object({
    id: entityIdSchema,
    heading: z
      .string()
      .max(120, 'Custom section heading must be at most 120 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Custom section heading cannot contain control characters',
      ),
    entries: createUniqueItemListSchema('Custom section', 50).default([]),
  })
  .strict();

export type CustomSection = z.infer<typeof customSectionSchema>;

export const customSectionsListSchema = z
  .array(customSectionSchema)
  .max(20, 'At most 20 custom sections allowed')
  .superRefine((sections, ctx) => {
    const seenIds = new Set<string>();
    sections.forEach((section, index) => {
      if (seenIds.has(section.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Custom section IDs must be unique',
        });
      }
      seenIds.add(section.id);
    });
  });

export type CustomSectionsList = z.infer<typeof customSectionsListSchema>;

export function toCustomSectionKey(id: EntityId): `custom:${EntityId}` {
  return `custom:${id}`;
}

export function createCustomSection(
  heading = '',
  entryTexts: readonly string[] = [],
): CustomSection {
  return {
    id: createId(),
    heading,
    entries: entryTexts.map((text) => ({ id: createId(), text })),
  };
}

export function getNonEmptyItems(items: readonly BulletItem[]): BulletItem[] {
  return items.filter((item) => item.text.trim().length > 0);
}

export function isSectionEmpty(items: readonly BulletItem[]): boolean {
  return getNonEmptyItems(items).length === 0;
}

export function getRenderableCustomSections(sections: readonly CustomSection[]): CustomSection[] {
  const renderable: CustomSection[] = [];
  for (const section of sections) {
    if (section.heading.trim().length === 0) {
      continue;
    }
    const nonEmptyEntries = getNonEmptyItems(section.entries);
    if (nonEmptyEntries.length === 0) {
      continue;
    }
    renderable.push({
      id: section.id,
      heading: section.heading,
      entries: nonEmptyEntries,
    });
  }
  return renderable;
}

export interface OptionalSectionsInput {
  achievements: readonly BulletItem[];
  languages: readonly BulletItem[];
  publications: readonly BulletItem[];
  customSections: readonly CustomSection[];
}

export interface RenderableOptionalSections {
  achievements?: BulletItem[];
  languages?: BulletItem[];
  publications?: BulletItem[];
  customSections: CustomSection[];
}

/**
 * Pure output filter that omits empty or whitespace-only optional/custom sections
 * without mutating the underlying canonical draft.
 */
export function getRenderableOptionalSections(
  input: OptionalSectionsInput,
): RenderableOptionalSections {
  const achievements = getNonEmptyItems(input.achievements);
  const languages = getNonEmptyItems(input.languages);
  const publications = getNonEmptyItems(input.publications);
  const customSections = getRenderableCustomSections(input.customSections);

  return {
    ...(achievements.length > 0 ? { achievements } : {}),
    ...(languages.length > 0 ? { languages } : {}),
    ...(publications.length > 0 ? { publications } : {}),
    customSections,
  };
}
