import { z } from 'zod';
import { isReversedDateRange, partialDateSchema } from './dates';
import { createId, entityIdSchema } from './ids';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const educationEntrySchema = z
  .object({
    id: entityIdSchema,
    institution: z
      .string()
      .max(200, 'Institution must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Institution cannot contain control characters',
      ),
    qualification: z
      .string()
      .max(200, 'Qualification must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Qualification cannot contain control characters',
      ),
    field: z
      .string()
      .max(200, 'Field of study must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Field of study cannot contain control characters',
      )
      .optional(),
    start: partialDateSchema.optional(),
    end: partialDateSchema.optional(),
    grade: z
      .string()
      .max(80, 'Grade must be at most 80 characters')
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Grade cannot contain control characters')
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (isReversedDateRange(value.start, value.end)) {
      ctx.addIssue({
        code: 'custom',
        path: ['end'],
        message: 'End date cannot precede start date',
      });
    }
  });

export type EducationEntry = z.infer<typeof educationEntrySchema>;

export const educationSectionSchema = z
  .array(educationEntrySchema)
  .max(30, 'At most 30 education entries allowed')
  .superRefine((entries, ctx) => {
    const seenIds = new Set<string>();
    entries.forEach((entry, index) => {
      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Education entry IDs must be unique',
        });
      }
      seenIds.add(entry.id);
    });
  });

export type EducationSection = z.infer<typeof educationSectionSchema>;

export function createEmptyEducationEntry(): EducationEntry {
  return {
    id: createId(),
    institution: '',
    qualification: '',
  };
}
