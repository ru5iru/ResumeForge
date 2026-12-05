import { z } from 'zod';
import { isReversedDateRange, partialDateSchema } from './dates';
import { createId, entityIdSchema } from './ids';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const bulletItemSchema = z
  .object({
    id: entityIdSchema,
    text: z
      .string()
      .max(1000, 'Bullet text must be at most 1000 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Bullet text cannot contain control characters',
      ),
  })
  .strict();

export type BulletItem = z.infer<typeof bulletItemSchema>;

export const experienceEntrySchema = z
  .object({
    id: entityIdSchema,
    company: z
      .string()
      .max(200, 'Company name must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Company name cannot contain control characters',
      ),
    role: z
      .string()
      .max(200, 'Role title must be at most 200 characters')
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Role title cannot contain control characters'),
    location: z
      .string()
      .max(200, 'Location must be at most 200 characters')
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Location cannot contain control characters')
      .optional(),
    start: partialDateSchema.optional(),
    end: partialDateSchema.optional(),
    current: z.boolean().default(false),
    bullets: z.array(bulletItemSchema).max(50, 'At most 50 bullets per role').default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.current && value.end !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'Current role cannot have an end date',
      });
    }

    if (isReversedDateRange(value.start, value.end)) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'End date cannot precede start date',
      });
    }

    const seenBulletIds = new Set<string>();
    value.bullets.forEach((bullet, index) => {
      if (seenBulletIds.has(bullet.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['bullets', index, 'id'],
          message: 'Bullet IDs must be unique within an experience entry',
        });
      }
      seenBulletIds.add(bullet.id);
    });
  });

export type ExperienceEntry = z.infer<typeof experienceEntrySchema>;

export const experienceSectionSchema = z
  .array(experienceEntrySchema)
  .max(50, 'At most 50 experience entries allowed')
  .superRefine((entries, ctx) => {
    const seenIds = new Set<string>();
    entries.forEach((entry, index) => {
      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Experience entry IDs must be unique',
        });
      }
      seenIds.add(entry.id);
    });
  });

export type ExperienceSection = z.infer<typeof experienceSectionSchema>;

export function createEmptyExperienceEntry(): ExperienceEntry {
  return {
    id: createId(),
    company: '',
    role: '',
    current: false,
    bullets: [],
  };
}
