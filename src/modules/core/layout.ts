import { z } from 'zod';
import { evaluateColorContrast, resumeColorsSchema } from './colors';
import { photoShapeSchema } from './photo';

export const TEMPLATE_IDS = [
  'classic',
  'modern',
  'professional',
  'academic',
  'compact',
  'technical',
  'entry',
  'photoHeader',
  'photoSidebar',
  'europassStyle',
  'executive',
  'creative',
] as const;
export const PAGE_SIZES = ['A4', 'Letter'] as const;
export const APPROVED_FONT_IDS = ['lmodern', 'tgtermes', 'tgheros', 'charter'] as const;
export const SPACING_MODES = ['compact', 'normal', 'relaxed'] as const;
export const ACCENT_COLOR_IDS = ['none', 'navy', 'slate', 'forest', 'burgundy'] as const;
export const DOCUMENT_LANGUAGES = ['en', 'es', 'fr', 'de', 'pt'] as const;
export const DATE_STYLES = ['mon-yyyy', 'mm-yyyy'] as const;

/**
 * Bounds for the optional per-document spacing overrides (ADR-0009). Every field is a bounded
 * number, so no override can carry LaTeX text. Absent fields fall back to the `spacing` preset.
 */
export const SPACING_OVERRIDE_BOUNDS = Object.freeze({
  lineSpread: { min: 0.9, max: 1.4, step: 0.05 },
  paragraphGapPt: { min: 0, max: 12, step: 1 },
  sectionGapPt: { min: 0, max: 28, step: 1 },
  entryGapPt: { min: 0, max: 20, step: 1 },
  bulletGapPt: { min: 0, max: 6, step: 0.5 },
  /** Extra space between a heading and its content, on top of the template's own (ADR-0012). */
  headingGapPt: { min: 0, max: 12, step: 1 },
} as const);

export const SPACING_OVERRIDE_KEYS = [
  'lineSpread',
  'paragraphGapPt',
  'sectionGapPt',
  'entryGapPt',
  'bulletGapPt',
  'headingGapPt',
] as const;
export type SpacingOverrideKey = (typeof SPACING_OVERRIDE_KEYS)[number];

export const MIN_FONT_SIZE_PT = 10;
export const MAX_FONT_SIZE_PT = 12;
export const MIN_MARGIN_MM = 12;
export const MAX_MARGIN_MM = 25;

export const DEFAULT_TEMPLATE_VERSION = '1.0.0';

const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;

export const templateIdSchema = z.enum(TEMPLATE_IDS);
export type TemplateId = z.infer<typeof templateIdSchema>;

export const pageSizeSchema = z.enum(PAGE_SIZES);
export type PageSize = z.infer<typeof pageSizeSchema>;

export const approvedFontIdSchema = z.enum(APPROVED_FONT_IDS);
export type ApprovedFontId = z.infer<typeof approvedFontIdSchema>;

export const spacingModeSchema = z.enum(SPACING_MODES);
export type SpacingMode = z.infer<typeof spacingModeSchema>;

export const accentColorIdSchema = z.enum(ACCENT_COLOR_IDS);
export type AccentColorId = z.infer<typeof accentColorIdSchema>;

export const documentLanguageSchema = z.enum(DOCUMENT_LANGUAGES);
export type DocumentLanguage = z.infer<typeof documentLanguageSchema>;

export const dateStyleSchema = z.enum(DATE_STYLES);
export type DateStyle = z.infer<typeof dateStyleSchema>;

export const templateVersionSchema = z
  .string()
  .regex(SEMVER_PATTERN, 'Template version must follow semantic versioning (major.minor.patch)');

function boundedStepNumber(key: SpacingOverrideKey, label: string) {
  const { min, max, step } = SPACING_OVERRIDE_BOUNDS[key];
  return z
    .number()
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`)
    .refine(
      (v) => Math.abs(v / step - Math.round(v / step)) < 1e-9,
      `${label} must be in steps of ${step}`,
    );
}

export const spacingOverridesSchema = z
  .object({
    lineSpread: boundedStepNumber('lineSpread', 'Line height').optional(),
    paragraphGapPt: boundedStepNumber('paragraphGapPt', 'Paragraph gap').optional(),
    sectionGapPt: boundedStepNumber('sectionGapPt', 'Section gap').optional(),
    entryGapPt: boundedStepNumber('entryGapPt', 'Entry gap').optional(),
    bulletGapPt: boundedStepNumber('bulletGapPt', 'Bullet gap').optional(),
    headingGapPt: boundedStepNumber('headingGapPt', 'Heading gap').optional(),
  })
  .strict();
export type SpacingOverrides = z.infer<typeof spacingOverridesSchema>;

/**
 * Per-section spacing (ADR-0012): the gap above a section's heading and the gap between its entries.
 * Both replace the document-wide value for that one section only.
 */
export const SECTION_SPACING_BOUNDS = Object.freeze({
  gapAbovePt: { min: 0, max: 40, step: 1 },
  entryGapPt: { min: 0, max: 20, step: 1 },
} as const);
export const SECTION_SPACING_KEYS = ['gapAbovePt', 'entryGapPt'] as const;
export type SectionSpacingKey = (typeof SECTION_SPACING_KEYS)[number];
export const MAX_SECTION_SPACING_ENTRIES = 20;

function sectionBoundedNumber(key: SectionSpacingKey, label: string) {
  const { min, max, step } = SECTION_SPACING_BOUNDS[key];
  return z
    .number()
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`)
    .refine(
      (v) => Math.abs(v / step - Math.round(v / step)) < 1e-9,
      `${label} must be in steps of ${step}`,
    );
}

// Mirrors `sectionKeySchema` in resume.ts (which imports this file); a unit test keeps them in step.
const SPACING_SECTION_KEY_PATTERN =
  /^(?:summary|experience|education|skills|projects|certifications|volunteer|achievements|languages|publications|custom:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

export const sectionSpacingEntrySchema = z
  .object({
    gapAbovePt: sectionBoundedNumber('gapAbovePt', 'Space above section').optional(),
    entryGapPt: sectionBoundedNumber('entryGapPt', 'Space between entries').optional(),
  })
  .strict();
export type SectionSpacingEntry = z.infer<typeof sectionSpacingEntrySchema>;

export const sectionSpacingSchema = z
  .record(
    z.string().regex(SPACING_SECTION_KEY_PATTERN, 'Not a section key'),
    sectionSpacingEntrySchema,
  )
  .refine(
    (value) => Object.keys(value).length <= MAX_SECTION_SPACING_ENTRIES,
    `At most ${MAX_SECTION_SPACING_ENTRIES} sections can have their own spacing`,
  );
export type SectionSpacing = z.infer<typeof sectionSpacingSchema>;

export const layoutSettingsSchema = z
  .object({
    templateId: templateIdSchema.default('classic'),
    templateVersion: templateVersionSchema.default(DEFAULT_TEMPLATE_VERSION),
    pageSize: pageSizeSchema.default('A4'),
    fontId: approvedFontIdSchema.default('lmodern'),
    fontSizePt: z
      .number()
      .min(MIN_FONT_SIZE_PT, `Font size must be at least ${MIN_FONT_SIZE_PT} pt`)
      .max(MAX_FONT_SIZE_PT, `Font size must be at most ${MAX_FONT_SIZE_PT} pt`)
      .refine((v) => Number.isInteger(v * 2), 'Font size must be in 0.5 pt increments')
      .default(11),
    marginMm: z
      .number()
      .int('Margin must be a whole integer in millimeters')
      .min(MIN_MARGIN_MM, `Margin must be at least ${MIN_MARGIN_MM} mm`)
      .max(MAX_MARGIN_MM, `Margin must be at most ${MAX_MARGIN_MM} mm`)
      .default(18),
    spacing: spacingModeSchema.default('normal'),
    spacingOverrides: spacingOverridesSchema.optional(),
    sectionSpacing: sectionSpacingSchema.optional(),
    colors: resumeColorsSchema.optional(),
    photoShape: photoShapeSchema.optional(),
    accent: accentColorIdSchema.default('none'),
    language: documentLanguageSchema.default('en'),
    dateStyle: dateStyleSchema.default('mon-yyyy'),
  })
  .strict()
  .superRefine((layout, ctx) => {
    // Colour contrast (ADR-0010): enforced here so the form, restore and the renderer agree.
    for (const issue of evaluateColorContrast(layout.colors, layout.accent)) {
      ctx.addIssue({
        code: 'custom',
        path: issue.field === 'accent' ? ['accent'] : ['colors', issue.field],
        message: issue.message,
      });
    }
  });

export type LayoutSettings = z.infer<typeof layoutSettingsSchema>;

export const DEFAULT_LAYOUT_SETTINGS: Readonly<LayoutSettings> = Object.freeze({
  templateId: 'classic',
  templateVersion: DEFAULT_TEMPLATE_VERSION,
  pageSize: 'A4',
  fontId: 'lmodern',
  fontSizePt: 11,
  marginMm: 18,
  spacing: 'normal',
  accent: 'none',
  language: 'en',
  dateStyle: 'mon-yyyy',
});

export function createDefaultLayoutSettings(): LayoutSettings {
  return { ...DEFAULT_LAYOUT_SETTINGS };
}

const LETTER_REGIONS = new Set(['US', 'CA', 'MX']);

/**
 * Picks a sensible default paper size for brand-new resumes based on the
 * local browser language tag (US, CA, MX -> Letter; all others -> A4).
 * Never alters existing resumes and never transmits locale data anywhere.
 */
export function getLocaleDefaultPageSize(language?: string): PageSize {
  const raw =
    language !== undefined
      ? language
      : typeof navigator !== 'undefined' && typeof navigator.language === 'string'
        ? navigator.language
        : '';
  const parts = raw.trim().split(/[-_]/);
  const region = parts.length >= 2 ? parts[parts.length - 1]?.toUpperCase() : undefined;
  return region && LETTER_REGIONS.has(region) ? 'Letter' : 'A4';
}
