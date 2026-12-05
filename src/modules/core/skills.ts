import { z } from 'zod';
import { createId, entityIdSchema } from './ids';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const skillItemSchema = z
  .object({
    id: entityIdSchema,
    text: z
      .string()
      .max(120, 'Skill item must be at most 120 characters')
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Skill item cannot contain control characters'),
  })
  .strict();

export type SkillItem = z.infer<typeof skillItemSchema>;

export const skillCategorySchema = z
  .object({
    id: entityIdSchema,
    label: z
      .string()
      .max(120, 'Skill category label must be at most 120 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Skill category label cannot contain control characters',
      ),
    items: z.array(skillItemSchema).max(60, 'At most 60 skills per category').default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    const seenItemIds = new Set<string>();
    value.items.forEach((item, index) => {
      if (seenItemIds.has(item.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'id'],
          message: 'Skill item IDs must be unique within a category',
        });
      }
      seenItemIds.add(item.id);
    });
  });

export type SkillCategory = z.infer<typeof skillCategorySchema>;

export const skillsSectionSchema = z
  .array(skillCategorySchema)
  .max(20, 'At most 20 skill categories allowed')
  .superRefine((categories, ctx) => {
    const seenIds = new Set<string>();
    categories.forEach((category, index) => {
      if (seenIds.has(category.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Skill category IDs must be unique',
        });
      }
      seenIds.add(category.id);
    });
  });

export type SkillsSection = z.infer<typeof skillsSectionSchema>;

export function createEmptySkillCategory(): SkillCategory {
  return {
    id: createId(),
    label: '',
    items: [],
  };
}

function reorderImmutable<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    throw new RangeError(`Reorder indices out of bounds: from=${fromIndex}, to=${toIndex}`);
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  if (moved !== undefined) {
    copy.splice(toIndex, 0, moved);
  }
  return copy;
}

export function reorderSkillCategories(
  categories: readonly SkillCategory[],
  fromIndex: number,
  toIndex: number,
): SkillCategory[] {
  return reorderImmutable(categories, fromIndex, toIndex);
}

export function reorderSkillItems(
  category: SkillCategory,
  fromIndex: number,
  toIndex: number,
): SkillCategory {
  return {
    ...category,
    items: reorderImmutable(category.items, fromIndex, toIndex),
  };
}

function normalizeInlineWhitespace(value: string): string {
  return value.trim().replace(/[ \t]+/g, ' ');
}

/**
 * Explicit on-request whitespace normalization for a skill category.
 * Preserves exact category and item IDs without mutating the input object.
 */
export function normalizeSkillCategoryWhitespace(category: SkillCategory): SkillCategory {
  return {
    id: category.id,
    label: normalizeInlineWhitespace(category.label),
    items: category.items.map((item) => ({
      id: item.id,
      text: normalizeInlineWhitespace(item.text),
    })),
  };
}

export function normalizeSkillsSectionWhitespace(section: readonly SkillCategory[]): SkillsSection {
  return section.map(normalizeSkillCategoryWhitespace);
}
