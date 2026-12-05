import { z } from 'zod';
import { isReversedDateRange, partialDateSchema } from './dates';
import { createId, entityIdSchema } from './ids';
import { safeHttpUrlSchema } from './projects';

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const certificationEntrySchema = z
  .object({
    id: entityIdSchema,
    name: z
      .string()
      .max(200, 'Certification name must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Certification name cannot contain control characters',
      ),
    issuer: z
      .string()
      .max(200, 'Issuer must be at most 200 characters')
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Issuer cannot contain control characters')
      .optional(),
    issued: partialDateSchema.optional(),
    expires: partialDateSchema.optional(),
    url: safeHttpUrlSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (isReversedDateRange(value.issued, value.expires)) {
      ctx.addIssue({
        code: 'custom',
        path: ['expires'],
        message: 'Expiration date cannot precede issued date',
      });
    }
  });

export type CertificationEntry = z.infer<typeof certificationEntrySchema>;

export const certificationsSectionSchema = z
  .array(certificationEntrySchema)
  .max(40, 'At most 40 certification entries allowed')
  .superRefine((entries, ctx) => {
    const seenIds = new Set<string>();
    entries.forEach((entry, index) => {
      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Certification entry IDs must be unique',
        });
      }
      seenIds.add(entry.id);
    });
  });

export type CertificationsSection = z.infer<typeof certificationsSectionSchema>;

export function createEmptyCertificationEntry(): CertificationEntry {
  return {
    id: createId(),
    name: '',
  };
}
