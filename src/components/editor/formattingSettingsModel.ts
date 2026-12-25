import {
  ACCENT_COLOR_IDS,
  COLOR_KEYS,
  contrastRatio,
  effectiveColors,
  HEX_COLOR_PATTERN,
  APPROVED_FONT_IDS,
  createDefaultLayoutSettings,
  layoutSettingsSchema,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_MM,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_MM,
  PAGE_SIZES,
  SECTION_SPACING_BOUNDS,
  SECTION_SPACING_KEYS,
  SPACING_MODES,
  SPACING_OVERRIDE_BOUNDS,
  SPACING_OVERRIDE_KEYS,
} from '../../modules/core';
import type {
  AccentColorId,
  ApprovedFontId,
  ColorKey,
  ResumeColors,
  DateStyle,
  DocumentLanguage,
  LayoutSettings,
  ResumeDocument,
  SectionSpacingKey,
  SpacingOverrideKey,
} from '../../modules/core';
import { STANDARD_SECTION_HEADINGS } from '../../modules/templates';
import type { TemplateOptionsManifest } from '../../modules/templates';
import { getTemplateOptionsManifest } from '../templates/templateGalleryModel';

export type SpacingOverrideValues = Partial<Record<SpacingOverrideKey, string>>;
export type SpacingOverrideErrors = Partial<Record<SpacingOverrideKey, string>>;

export const SPACING_OVERRIDE_LABELS: Readonly<Record<SpacingOverrideKey, string>> = {
  lineSpread: 'Line height',
  paragraphGapPt: 'Paragraph gap (pt)',
  sectionGapPt: 'Space between sections (pt)',
  entryGapPt: 'Space between entries (pt)',
  bulletGapPt: 'Bullet gap (pt)',
  headingGapPt: 'Extra space below headings (pt)',
};

/** Per-section controls (ADR-0012). */
export type SectionSpacingFieldValues = Partial<Record<SectionSpacingKey, string>>;
export type SectionSpacingValues = Readonly<Record<string, SectionSpacingFieldValues>>;
export type SectionSpacingErrors = Readonly<Record<string, SectionSpacingFieldValues>>;

export const SECTION_SPACING_LABELS: Readonly<Record<SectionSpacingKey, string>> = {
  gapAbovePt: 'Space above (pt)',
  entryGapPt: 'Space between entries (pt)',
};

export interface SpacingSectionOption {
  readonly key: string;
  readonly label: string;
}

/** Sections shown under "Spacing by section": the visible ones in order, plus any with stored values. */
export function listSpacingSections(
  document: Pick<ResumeDocument, 'sectionOrder' | 'hiddenSections' | 'customSections' | 'layout'>,
): readonly SpacingSectionOption[] {
  const labelFor = (key: string): string => {
    if (key.startsWith('custom:')) {
      const custom = document.customSections.find((section) => `custom:${section.id}` === key);
      return custom?.heading.trim() || 'Custom section';
    }
    return STANDARD_SECTION_HEADINGS[key as keyof typeof STANDARD_SECTION_HEADINGS] ?? key;
  };
  const hidden = new Set<string>(document.hiddenSections);
  const keys = document.sectionOrder.filter((key) => !hidden.has(key));
  const known = new Set<string>(document.sectionOrder);
  const stored = Object.keys(document.layout.sectionSpacing ?? {}).filter((key) => known.has(key));
  return [...new Set([...keys, ...stored])].map((key) => ({ key, label: labelFor(key) }));
}

/** Bounds for one per-section control, narrowed by the template's matching global limit. */
export function getSectionSpacingRange(
  manifest: TemplateOptionsManifest,
  key: SectionSpacingKey,
): { min: number; max: number; step: number } {
  const global = SECTION_SPACING_BOUNDS[key];
  const limit = manifest.spacingLimits?.[key === 'gapAbovePt' ? 'sectionGapPt' : 'entryGapPt'];
  return {
    min: Math.max(global.min, limit?.min ?? global.min),
    max: Math.min(global.max, limit?.max ?? global.max),
    step: global.step,
  };
}

export function countSectionSpacing(values: SectionSpacingValues | undefined): number {
  return Object.values(values ?? {}).reduce(
    (total, entry) =>
      total + SECTION_SPACING_KEYS.filter((key) => (entry[key] ?? '').trim().length > 0).length,
    0,
  );
}

/** What each preset already does, shown as the starting point of an untouched control. */
export const SPACING_PRESET_DISPLAY: Readonly<
  Record<'compact' | 'normal' | 'relaxed', Readonly<Record<SpacingOverrideKey, number | null>>>
> = {
  compact: {
    lineSpread: 0.95,
    paragraphGapPt: 2,
    sectionGapPt: null,
    entryGapPt: 3,
    bulletGapPt: null,
    headingGapPt: null,
  },
  normal: {
    lineSpread: 1.05,
    paragraphGapPt: 4,
    sectionGapPt: null,
    entryGapPt: 6,
    bulletGapPt: null,
    headingGapPt: null,
  },
  relaxed: {
    lineSpread: 1.15,
    paragraphGapPt: 6,
    sectionGapPt: null,
    entryGapPt: 12,
    bulletGapPt: null,
    headingGapPt: null,
  },
};

/** Bounds for one control: the global bounds narrowed by the template manifest. */
export function getSpacingOverrideRange(
  manifest: TemplateOptionsManifest,
  key: SpacingOverrideKey,
): { min: number; max: number; step: number } {
  const global = SPACING_OVERRIDE_BOUNDS[key];
  const limit = manifest.spacingLimits?.[key];
  return {
    min: Math.max(global.min, limit?.min ?? global.min),
    max: Math.min(global.max, limit?.max ?? global.max),
    step: global.step,
  };
}

export function countSpacingOverrides(values: SpacingOverrideValues | undefined): number {
  return SPACING_OVERRIDE_KEYS.filter((key) => (values?.[key] ?? '').trim().length > 0).length;
}

export type ColorValues = Partial<Record<ColorKey, string>>;
export type ColorErrors = Partial<Record<ColorKey, string>>;

export const COLOR_LABELS: Readonly<Record<ColorKey, string>> = {
  background: 'Background colour',
  text: 'Text colour',
  heading: 'Heading colour',
};

export interface ColorSwatch {
  readonly name: string;
  readonly hex: string;
}

const TEXT_SWATCHES: readonly ColorSwatch[] = [
  { name: 'Black', hex: '#000000' },
  { name: 'Charcoal', hex: '#222222' },
  { name: 'Navy', hex: '#14365D' },
  { name: 'Forest', hex: '#1B4332' },
  { name: 'Burgundy', hex: '#5C1A2A' },
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Off-white', hex: '#F5F5F5' },
];

/** Curated choices per field (ADR-0010); any six-digit hex can also be typed. */
export const COLOR_SWATCHES: Readonly<Record<ColorKey, readonly ColorSwatch[]>> = {
  background: [
    { name: 'White', hex: '#FFFFFF' },
    { name: 'Warm paper', hex: '#FAF7F0' },
    { name: 'Light grey', hex: '#F2F2F2' },
    { name: 'Soft blue', hex: '#EEF4F8' },
    { name: 'Charcoal', hex: '#20242A' },
    { name: 'Midnight', hex: '#14213D' },
  ],
  text: TEXT_SWATCHES,
  heading: TEXT_SWATCHES,
};

/** Trims, upper-cases and adds a missing `#`; anything that is not six hex digits is left for validation. */
export function normalizeHexInput(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.length === 0) {
    return '';
  }
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return HEX_COLOR_PATTERN.test(withHash) ? withHash : trimmed;
}

export function countColors(values: ColorValues | undefined): number {
  return COLOR_KEYS.filter((key) => (values?.[key] ?? '').trim().length > 0).length;
}

export interface ColorContrastReadout {
  readonly key: ColorKey;
  readonly ratio: number;
  readonly required: number;
  readonly ok: boolean;
}

/** Live ratios for the draft; only fields whose hex is valid are reported. */
export function describeColorContrast(values: ColorValues | undefined): ColorContrastReadout[] {
  const candidate: ResumeColors = {};
  for (const key of COLOR_KEYS) {
    const hex = normalizeHexInput(values?.[key] ?? '');
    if (HEX_COLOR_PATTERN.test(hex)) {
      candidate[key] = hex;
    }
  }
  const eff = effectiveColors(candidate);
  const readouts: ColorContrastReadout[] = [];
  if (candidate.text !== undefined || candidate.background !== undefined) {
    const ratio = contrastRatio(eff.text, eff.background);
    readouts.push({ key: 'text', ratio, required: 4.5, ok: ratio >= 4.5 });
  }
  if (candidate.heading !== undefined) {
    const ratio = contrastRatio(eff.heading, eff.background);
    readouts.push({ key: 'heading', ratio, required: 4.5, ok: ratio >= 4.5 });
  }
  return readouts;
}

/** True when the page background is dark enough that printing will use a lot of ink. */
export function isDarkBackground(values: ColorValues | undefined): boolean {
  const hex = normalizeHexInput(values?.background ?? '');
  return HEX_COLOR_PATTERN.test(hex) && contrastRatio(hex, '#FFFFFF') >= 8;
}

export const DATE_STYLE_LABELS: Readonly<Record<DateStyle, string>> = {
  'mon-yyyy': 'Mon YYYY (e.g. Jan 2022)',
  'mm-yyyy': 'MM/YYYY (e.g. 01/2022)',
};

export const LANGUAGE_LABELS: Readonly<Record<DocumentLanguage, string>> = {
  en: 'English',
  es: 'Español (Spanish)',
  fr: 'Français (French)',
  de: 'Deutsch (German)',
  pt: 'Português (Portuguese)',
};

export const ACCENT_LABELS: Readonly<Record<AccentColorId, string>> = {
  none: 'None (black)',
  navy: 'Navy',
  slate: 'Slate',
  forest: 'Forest',
  burgundy: 'Burgundy',
};

export const FONT_LABELS: Readonly<Record<ApprovedFontId, string>> = {
  lmodern: 'Latin Modern Roman (Classic Serif)',
  tgtermes: 'Latin Modern Dunhill (Editorial Serif)',
  tgheros: 'Latin Modern Sans (Sans-serif)',
  charter: 'Latin Modern Proportional (Slab / Technical)',
};

export interface FormattingSettingsFormValues {
  readonly pageSize: string;
  readonly fontId: string;
  readonly fontSizePt: string;
  readonly marginMm: string;
  readonly spacing: string;
  /** Text per control; a missing or blank entry means "use the preset" (ADR-0009). */
  readonly spacingOverrides?: SpacingOverrideValues;
  /** Text per section and control; a blank or missing entry means "no override" (ADR-0012). */
  readonly sectionSpacing?: SectionSpacingValues;
  /** Text per colour; a blank entry means the default (white page, black text). */
  readonly colors?: ColorValues;
  readonly accent: string;
  readonly language?: string;
  readonly dateStyle?: string;
}

export interface FormattingSettingsFieldErrors {
  readonly pageSize?: string;
  readonly fontId?: string;
  readonly fontSizePt?: string;
  readonly marginMm?: string;
  readonly spacing?: string;
  readonly spacingOverrides?: SpacingOverrideErrors;
  readonly sectionSpacing?: SectionSpacingErrors;
  readonly colors?: ColorErrors;
  readonly accent?: string;
  readonly language?: string;
  readonly dateStyle?: string;
  readonly root?: string;
}

export type FormattingSettingsValidationResult =
  | { readonly ok: true; readonly layout: LayoutSettings }
  | { readonly ok: false; readonly fieldErrors: FormattingSettingsFieldErrors };

export function layoutSettingsToFormValues(layout: LayoutSettings): FormattingSettingsFormValues {
  return {
    pageSize: layout.pageSize,
    fontId: layout.fontId,
    fontSizePt: String(layout.fontSizePt),
    marginMm: String(layout.marginMm),
    spacing: layout.spacing,
    spacingOverrides: Object.fromEntries(
      SPACING_OVERRIDE_KEYS.flatMap((key) => {
        const value = layout.spacingOverrides?.[key];
        return value === undefined ? [] : [[key, String(value)]];
      }),
    ),
    sectionSpacing: Object.fromEntries(
      Object.entries(layout.sectionSpacing ?? {}).map(([section, entry]) => [
        section,
        Object.fromEntries(
          SECTION_SPACING_KEYS.flatMap((key) => {
            const value = entry[key];
            return value === undefined ? [] : [[key, String(value)]];
          }),
        ),
      ]),
    ),
    colors: Object.fromEntries(
      COLOR_KEYS.flatMap((key) => {
        const value = layout.colors?.[key];
        return value === undefined ? [] : [[key, value]];
      }),
    ),
    accent: layout.accent,
    language: layout.language,
    dateStyle: layout.dateStyle,
  };
}

/**
 * `resumeRepository.update` merges `layout` shallowly, so a key that is simply omitted survives.
 * When custom spacing is removed, the patch must carry an explicit `undefined` for it (ADR-0009).
 */
export function withSpacingOverridesCleared(
  stored: LayoutSettings,
  next: LayoutSettings,
): LayoutSettings {
  return withOptionalLayoutKeysCleared(stored, next);
}

/** Same rule for every optional layout key: spacing overrides (ADR-0009) and colours (ADR-0010). */
export function withOptionalLayoutKeysCleared(
  stored: LayoutSettings,
  next: LayoutSettings,
): LayoutSettings {
  let result = next;
  if (stored.spacingOverrides !== undefined && next.spacingOverrides === undefined) {
    result = { ...result, spacingOverrides: undefined };
  }
  if (stored.sectionSpacing !== undefined && next.sectionSpacing === undefined) {
    result = { ...result, sectionSpacing: undefined };
  }
  if (stored.colors !== undefined && next.colors === undefined) {
    result = { ...result, colors: undefined };
  }
  if (stored.photoShape !== undefined && next.photoShape === undefined) {
    result = { ...result, photoShape: undefined };
  }
  return result;
}

export function restoreDefaultFormattingSettings(currentLayout: LayoutSettings): LayoutSettings {
  const defaults = createDefaultLayoutSettings();
  return withOptionalLayoutKeysCleared(currentLayout, {
    ...defaults,
    templateId: currentLayout.templateId,
    templateVersion: currentLayout.templateVersion,
  });
}

export function validateFormattingSettings(
  currentLayout: LayoutSettings,
  values: FormattingSettingsFormValues,
): FormattingSettingsValidationResult {
  const fontSizeNum = Number(values.fontSizePt.trim());
  const marginNum = Number(values.marginMm.trim());

  const overrideValues =
    values.spacingOverrides ?? layoutSettingsToFormValues(currentLayout).spacingOverrides;
  const overrideCandidate: Record<string, number> = {};
  for (const key of SPACING_OVERRIDE_KEYS) {
    const raw = (overrideValues?.[key] ?? '').trim();
    if (raw.length > 0) {
      overrideCandidate[key] = Number(raw);
    }
  }

  const sectionValues =
    values.sectionSpacing ?? layoutSettingsToFormValues(currentLayout).sectionSpacing;
  const sectionCandidate: Record<string, Record<string, number>> = {};
  for (const [section, entry] of Object.entries(sectionValues ?? {})) {
    for (const key of SECTION_SPACING_KEYS) {
      const raw = (entry[key] ?? '').trim();
      if (raw.length > 0) {
        (sectionCandidate[section] ??= {})[key] = Number(raw);
      }
    }
  }

  const colorValues = values.colors ?? layoutSettingsToFormValues(currentLayout).colors;
  const colorCandidate: Record<string, string> = {};
  for (const key of COLOR_KEYS) {
    const raw = normalizeHexInput(colorValues?.[key] ?? '');
    if (raw.length > 0) {
      colorCandidate[key] = raw;
    }
  }

  const candidate = {
    templateId: currentLayout.templateId,
    templateVersion: currentLayout.templateVersion,
    pageSize: values.pageSize,
    fontId: values.fontId,
    fontSizePt: values.fontSizePt.trim().length > 0 ? fontSizeNum : Number.NaN,
    marginMm: values.marginMm.trim().length > 0 ? marginNum : Number.NaN,
    spacing: values.spacing,
    ...(Object.keys(overrideCandidate).length > 0 ? { spacingOverrides: overrideCandidate } : {}),
    ...(Object.keys(sectionCandidate).length > 0 ? { sectionSpacing: sectionCandidate } : {}),
    ...(Object.keys(colorCandidate).length > 0 ? { colors: colorCandidate } : {}),
    // The photo shape is chosen in the photo control (ADR-0011), so saving formatting keeps it.
    ...(currentLayout.photoShape ? { photoShape: currentLayout.photoShape } : {}),
    accent: values.accent,
    language: values.language ?? currentLayout.language,
    dateStyle: values.dateStyle ?? currentLayout.dateStyle,
  };

  const parsed = layoutSettingsSchema.safeParse(candidate);
  const manifest = getTemplateOptionsManifest(currentLayout.templateId);
  if (parsed.success) {
    const manifestErrors: {
      pageSize?: string;
      fontId?: string;
      fontSizePt?: string;
      marginMm?: string;
      spacing?: string;
      spacingOverrides?: SpacingOverrideErrors;
      sectionSpacing?: Record<string, SectionSpacingFieldValues>;
      accent?: string;
    } = {};

    if (!manifest.pageSizes.includes(parsed.data.pageSize)) {
      manifestErrors.pageSize = `This template supports page sizes: ${manifest.pageSizes.join(', ')}`;
    }
    if (!manifest.fontIds.includes(parsed.data.fontId)) {
      manifestErrors.fontId = `This template supports fonts: ${manifest.fontIds.join(', ')}`;
    }
    if (
      parsed.data.fontSizePt < manifest.fontSizePt.min ||
      parsed.data.fontSizePt > manifest.fontSizePt.max
    ) {
      manifestErrors.fontSizePt = `This template supports font sizes between ${manifest.fontSizePt.min} and ${manifest.fontSizePt.max} pt`;
    }
    if (
      parsed.data.marginMm < manifest.marginMm.min ||
      parsed.data.marginMm > manifest.marginMm.max
    ) {
      manifestErrors.marginMm = `This template supports margins between ${manifest.marginMm.min} and ${manifest.marginMm.max} mm`;
    }
    if (!manifest.spacings.includes(parsed.data.spacing)) {
      manifestErrors.spacing = `This template supports spacing: ${manifest.spacings.join(', ')}`;
    }
    const overrideRangeErrors: SpacingOverrideErrors = {};
    for (const key of SPACING_OVERRIDE_KEYS) {
      const value = parsed.data.spacingOverrides?.[key];
      if (value === undefined) {
        continue;
      }
      const range = getSpacingOverrideRange(manifest, key);
      if (value < range.min || value > range.max) {
        overrideRangeErrors[key] = `This template supports ${range.min}–${range.max}`;
      }
    }
    if (Object.keys(overrideRangeErrors).length > 0) {
      manifestErrors.spacingOverrides = overrideRangeErrors;
    }
    const sectionRangeErrors: Record<string, SectionSpacingFieldValues> = {};
    for (const [section, entry] of Object.entries(parsed.data.sectionSpacing ?? {})) {
      for (const key of SECTION_SPACING_KEYS) {
        const value = entry[key];
        if (value === undefined) {
          continue;
        }
        const range = getSectionSpacingRange(manifest, key);
        if (value < range.min || value > range.max) {
          (sectionRangeErrors[section] ??= {})[key] =
            `This template supports ${range.min}–${range.max}`;
        }
      }
    }
    if (Object.keys(sectionRangeErrors).length > 0) {
      manifestErrors.sectionSpacing = sectionRangeErrors;
    }
    if (!manifest.accents.includes(parsed.data.accent)) {
      manifestErrors.accent = `This template supports accents: ${manifest.accents.join(', ')}`;
    }

    if (Object.keys(manifestErrors).length > 0) {
      return { ok: false, fieldErrors: manifestErrors };
    }
    return { ok: true, layout: parsed.data };
  }

  let pageSizeError: string | undefined;
  let fontIdError: string | undefined;
  let fontSizePtError: string | undefined;
  let marginMmError: string | undefined;
  let spacingError: string | undefined;
  let accentError: string | undefined;
  const overrideErrors: SpacingOverrideErrors = {};
  const sectionErrors: Record<string, SectionSpacingFieldValues> = {};
  const colorErrors: ColorErrors = {};
  let rootError: string | undefined;

  for (const issue of parsed.error.issues) {
    const head = issue.path[0];
    if (head === 'pageSize' && !pageSizeError) {
      pageSizeError = `Page size must be one of: ${PAGE_SIZES.join(', ')}`;
    } else if (head === 'fontId' && !fontIdError) {
      fontIdError = `Font must be one of: ${APPROVED_FONT_IDS.join(', ')}`;
    } else if (head === 'fontSizePt' && !fontSizePtError) {
      fontSizePtError = Number.isNaN(fontSizeNum)
        ? `Font size must be between ${MIN_FONT_SIZE_PT} and ${MAX_FONT_SIZE_PT} pt`
        : issue.message;
    } else if (head === 'marginMm' && !marginMmError) {
      marginMmError = Number.isNaN(marginNum)
        ? `Margin must be an integer between ${MIN_MARGIN_MM} and ${MAX_MARGIN_MM} mm`
        : issue.message;
    } else if (head === 'spacing' && !spacingError) {
      spacingError = `Spacing must be one of: ${SPACING_MODES.join(', ')}`;
    } else if (head === 'spacingOverrides') {
      const key = issue.path[1] as SpacingOverrideKey | undefined;
      if (key && SPACING_OVERRIDE_KEYS.includes(key) && !overrideErrors[key]) {
        const range = SPACING_OVERRIDE_BOUNDS[key];
        overrideErrors[key] = Number.isNaN(overrideCandidate[key])
          ? `Enter a number between ${range.min} and ${range.max}`
          : issue.message;
      } else if (!rootError) {
        rootError = issue.message;
      }
    } else if (head === 'sectionSpacing') {
      const section = issue.path[1];
      const key = issue.path[2] as SectionSpacingKey | undefined;
      if (typeof section === 'string' && key && SECTION_SPACING_KEYS.includes(key)) {
        const entryErrors = (sectionErrors[section] ??= {});
        if (!entryErrors[key]) {
          const range = SECTION_SPACING_BOUNDS[key];
          entryErrors[key] = Number.isNaN(sectionCandidate[section]?.[key])
            ? `Enter a number between ${range.min} and ${range.max}`
            : issue.message;
        }
      } else if (!rootError) {
        rootError = issue.message;
      }
    } else if (head === 'colors') {
      const key = issue.path[1] as ColorKey | undefined;
      if (key && COLOR_KEYS.includes(key) && !colorErrors[key]) {
        colorErrors[key] = issue.message;
      } else if (!rootError) {
        rootError = issue.message;
      }
    } else if (head === 'accent' && !accentError) {
      accentError = ACCENT_COLOR_IDS.includes(candidate.accent as AccentColorId)
        ? issue.message
        : `Accent colour must be one of: ${ACCENT_COLOR_IDS.join(', ')}`;
    } else if (!rootError) {
      rootError = issue.message;
    }
  }

  return {
    ok: false,
    fieldErrors: {
      ...(pageSizeError ? { pageSize: pageSizeError } : {}),
      ...(fontIdError ? { fontId: fontIdError } : {}),
      ...(fontSizePtError ? { fontSizePt: fontSizePtError } : {}),
      ...(marginMmError ? { marginMm: marginMmError } : {}),
      ...(spacingError ? { spacing: spacingError } : {}),
      ...(Object.keys(overrideErrors).length > 0 ? { spacingOverrides: overrideErrors } : {}),
      ...(Object.keys(sectionErrors).length > 0 ? { sectionSpacing: sectionErrors } : {}),
      ...(Object.keys(colorErrors).length > 0 ? { colors: colorErrors } : {}),
      ...(accentError ? { accent: accentError } : {}),
      ...(rootError ? { root: rootError } : {}),
    },
  };
}

/** Page count of the last compile plus whether the stored layout has changed since (RF-306). */
export interface PageFitInfo {
  readonly pageCount: number | null;
  readonly stale: boolean;
}

export interface PageFitMessage {
  readonly tone: 'neutral' | 'good' | 'warn';
  readonly text: string;
}

/** Plain-language fit hint; the page count only comes from an existing compile (no extra pass). */
export function describePageFit(info: PageFitInfo | null | undefined): PageFitMessage {
  if (!info) {
    return { tone: 'neutral', text: 'Compile a PDF to see the page count for these settings.' };
  }
  if (info.pageCount === null || !Number.isInteger(info.pageCount) || info.pageCount < 1) {
    return {
      tone: 'neutral',
      text: 'The last compile gave no page count. Compile again to check the fit.',
    };
  }
  const base =
    info.pageCount === 1
      ? 'Fits on 1 page.'
      : `${info.pageCount} pages. Tighter spacing or margins may bring it to 1 page.`;
  const tone = info.pageCount === 1 ? 'good' : 'warn';
  return info.stale
    ? {
        tone: 'neutral',
        text: `Last compile: ${base} Settings changed since, so compile again to update.`,
      }
    : { tone, text: `Last compile: ${base}` };
}
