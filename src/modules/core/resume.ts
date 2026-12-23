import { z } from 'zod';
import { certificationsSectionSchema } from './certifications';
import { contactSchema, createEmptyContact } from './contact';
import { educationSectionSchema } from './education';
import { experienceSectionSchema } from './experience';
import { createId, entityIdSchema, nowUtcTimestamp, utcTimestampSchema } from './ids';
import { createDefaultLayoutSettings, layoutSettingsSchema } from './layout';
import {
  achievementsSectionSchema,
  customSectionsListSchema,
  languagesSectionSchema,
  publicationsSectionSchema,
  toCustomSectionKey,
} from './optionalSections';
import { resumePhotoSchema } from './photo';
import { projectsSectionSchema } from './projects';
import { skillsSectionSchema } from './skills';
import { volunteerSectionSchema } from './volunteer';

export const RESUME_SCHEMA_VERSION = 1 as const;

export const STANDARD_SECTION_KEYS = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'volunteer',
  'achievements',
  'languages',
  'publications',
] as const;

export type StandardSectionKey = (typeof STANDARD_SECTION_KEYS)[number];
export type SectionKey = StandardSectionKey | `custom:${string}`;

const STANDARD_SECTION_KEY_SET = new Set<string>(STANDARD_SECTION_KEYS);
const CUSTOM_SECTION_KEY_PATTERN =
  /^custom:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Single-line control-char check
const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;
// Multi-line summary allows \n and \t, rejects all other C0/C1 control characters
const MULTILINE_DISALLOWED_CONTROL_PATTERN = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/; // eslint-disable-line no-control-regex

export const sectionKeySchema = z
  .string()
  .refine(
    (value): value is SectionKey =>
      STANDARD_SECTION_KEY_SET.has(value) || CUSTOM_SECTION_KEY_PATTERN.test(value),
    'Must be a standard section key or custom:<uuid>',
  );

export const resumeDocumentBaseSchema = z
  .object({
    schemaVersion: z.literal(RESUME_SCHEMA_VERSION),
    id: entityIdSchema,
    title: z
      .string()
      .max(200, 'Resume title must be at most 200 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Resume title cannot contain control characters',
      ),
    revision: z.number().int('Revision must be an integer').min(1, 'Revision must be at least 1'),
    createdAt: utcTimestampSchema,
    updatedAt: utcTimestampSchema,
    contact: contactSchema,
    summary: z
      .string()
      .max(5000, 'Summary must be at most 5000 characters')
      .refine(
        (v) => !MULTILINE_DISALLOWED_CONTROL_PATTERN.test(v),
        'Summary cannot contain disallowed control characters',
      )
      .optional(),
    experience: experienceSectionSchema.default([]),
    education: educationSectionSchema.default([]),
    skills: skillsSectionSchema.default([]),
    projects: projectsSectionSchema.default([]),
    certifications: certificationsSectionSchema.default([]),
    volunteer: volunteerSectionSchema.default([]),
    achievements: achievementsSectionSchema.default([]),
    languages: languagesSectionSchema.default([]),
    publications: publicationsSectionSchema.default([]),
    customSections: customSectionsListSchema.default([]),
    sectionOrder: z.array(sectionKeySchema),
    hiddenSections: z.array(sectionKeySchema).default([]),
    layout: layoutSettingsSchema,
    photo: resumePhotoSchema.optional(),
    variantOf: entityIdSchema.optional(),
    variantLabel: z
      .string()
      .max(120, 'Variant label must be at most 120 characters')
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Variant label cannot contain control characters',
      )
      .optional(),
  })
  .strict()
  .superRefine((doc, ctx) => {
    const registeredKeys = new Set<string>([
      ...STANDARD_SECTION_KEYS,
      ...doc.customSections.map((section) => toCustomSectionKey(section.id)),
    ]);

    const seenOrder = new Set<string>();
    doc.sectionOrder.forEach((key, index) => {
      if (seenOrder.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sectionOrder', index],
          message: `Duplicate section key in sectionOrder: ${key}`,
        });
      }
      if (!registeredKeys.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sectionOrder', index],
          message: `Unregistered section key in sectionOrder: ${key}`,
        });
      }
      seenOrder.add(key);
    });

    for (const requiredKey of registeredKeys) {
      if (!seenOrder.has(requiredKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sectionOrder'],
          message: `Missing registered section key in sectionOrder: ${requiredKey}`,
        });
      }
    }

    const seenHidden = new Set<string>();
    doc.hiddenSections.forEach((key, index) => {
      if (seenHidden.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hiddenSections', index],
          message: `Duplicate section key in hiddenSections: ${key}`,
        });
      }
      if (!registeredKeys.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hiddenSections', index],
          message: `Unregistered section key in hiddenSections: ${key}`,
        });
      }
      seenHidden.add(key);
    });
  });

/**
 * ADR-0007 legacy input normalizer: stored v1 resumes/backups saved before RF-278
 * omit `'volunteer'` from `sectionOrder`. Appends `'volunteer'` to `sectionOrder`,
 * defaults `volunteer: []`, and hides `'volunteer'` when empty so older documents
 * load and render byte-identically.
 */
function normalizeLegacyResumeDocumentInput(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return input;
  }
  const record = input as Record<string, unknown>;
  if (!Array.isArray(record.sectionOrder)) {
    return input;
  }
  const hasVolunteerInOrder = record.sectionOrder.includes('volunteer');
  if (hasVolunteerInOrder) {
    return input;
  }
  const existingVolunteer = Array.isArray(record.volunteer) ? record.volunteer : [];
  const existingHidden = Array.isArray(record.hiddenSections) ? record.hiddenSections : [];
  const nextHidden =
    existingVolunteer.length === 0 && !existingHidden.includes('volunteer')
      ? [...existingHidden, 'volunteer']
      : existingHidden;

  return {
    ...record,
    volunteer: existingVolunteer,
    sectionOrder: [...record.sectionOrder, 'volunteer'],
    hiddenSections: nextHidden,
  };
}

export const resumeDocumentSchema = z.preprocess(
  normalizeLegacyResumeDocumentInput,
  resumeDocumentBaseSchema,
);

export type ResumeDocument = z.infer<typeof resumeDocumentBaseSchema>;

export interface ResumeValidationIssue {
  readonly path: string;
  readonly message: string;
}

export type ParseResumeDocumentResult =
  | { readonly ok: true; readonly value: ResumeDocument }
  | {
      readonly ok: false;
      readonly kind: 'unsupported_version';
      readonly foundVersion: unknown;
      readonly supportedVersion: typeof RESUME_SCHEMA_VERSION;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly kind: 'invalid';
      readonly issues: ReadonlyArray<ResumeValidationIssue>;
    };

/**
 * Parses an unknown payload into a canonical ResumeDocument.
 * Explicitly flags future or unknown schemaVersion values as `unsupported_version`
 * rather than silently coercing or dropping fields.
 */
export function parseResumeDocument(input: unknown): ParseResumeDocumentResult {
  if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
    const candidate = input as Record<string, unknown>;
    if (
      'schemaVersion' in candidate &&
      typeof candidate.schemaVersion === 'number' &&
      candidate.schemaVersion !== RESUME_SCHEMA_VERSION
    ) {
      return {
        ok: false,
        kind: 'unsupported_version',
        foundVersion: candidate.schemaVersion,
        supportedVersion: RESUME_SCHEMA_VERSION,
        message: `Unsupported resume schemaVersion ${String(candidate.schemaVersion)}; this build supports schemaVersion ${RESUME_SCHEMA_VERSION}.`,
      };
    }
  }

  const parsed = resumeDocumentSchema.safeParse(input);
  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }

  return {
    ok: false,
    kind: 'invalid',
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    })),
  };
}

export function createEmptyResumeDocument(title = 'Untitled Resume'): ResumeDocument {
  const now = nowUtcTimestamp();
  return {
    schemaVersion: RESUME_SCHEMA_VERSION,
    id: createId(),
    title,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    contact: createEmptyContact(),
    experience: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    volunteer: [],
    achievements: [],
    languages: [],
    publications: [],
    customSections: [],
    sectionOrder: [...STANDARD_SECTION_KEYS],
    hiddenSections: [],
    layout: createDefaultLayoutSettings(),
  };
}
