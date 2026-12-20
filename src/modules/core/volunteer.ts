import { z } from 'zod';
import { partialDateSchema } from './dates';
import { bulletItemSchema } from './experience';
import { createId, entityIdSchema } from './ids';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const volunteerEntrySchema = z
  .object({
    id: entityIdSchema,
    organization: z
      .string()
      .max(160, 'Organization must be at most 160 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Organization cannot contain control characters',
      ),
    role: z
      .string()
      .max(160, 'Role must be at most 160 characters')
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Role cannot contain control characters'),
    start: partialDateSchema.optional(),
    end: partialDateSchema.optional(),
    current: z.boolean().default(false),
    bullets: z
      .array(bulletItemSchema)
      .max(30, 'At most 30 bullets per volunteer entry')
      .default([]),
  })
  .strict();

export type VolunteerEntry = z.infer<typeof volunteerEntrySchema>;

export const volunteerSectionSchema = z
  .array(volunteerEntrySchema)
  .max(50, 'At most 50 volunteer entries');

export type VolunteerSection = z.infer<typeof volunteerSectionSchema>;

export function createEmptyVolunteerEntry(): VolunteerEntry {
  return {
    id: createId(),
    organization: '',
    role: '',
    current: false,
    bullets: [],
  };
}
