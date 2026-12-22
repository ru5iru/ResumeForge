import {
  ACCENT_COLOR_IDS,
  APPROVED_FONT_IDS,
  createDefaultLayoutSettings,
  layoutSettingsSchema,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_MM,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_MM,
  PAGE_SIZES,
  SPACING_MODES,
  SPACING_OVERRIDE_BOUNDS,
  SPACING_OVERRIDE_KEYS,
} from '../../modules/core';
import type {
  AccentColorId,
  ApprovedFontId,
  DateStyle,
  DocumentLanguage,
  LayoutSettings,
  SpacingOverrideKey,
} from '../../modules/core';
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
};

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
  },
  normal: {
    lineSpread: 1.05,
    paragraphGapPt: 4,
    sectionGapPt: null,
    entryGapPt: 6,
    bulletGapPt: null,
  },
  relaxed: {
    lineSpread: 1.15,
    paragraphGapPt: 6,
    sectionGapPt: null,
    entryGapPt: 12,
    bulletGapPt: null,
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
  return stored.spacingOverrides !== undefined && next.spacingOverrides === undefined
    ? { ...next, spacingOverrides: undefined }
    : next;
}

export function restoreDefaultFormattingSettings(currentLayout: LayoutSettings): LayoutSettings {
  const defaults = createDefaultLayoutSettings();
  return withSpacingOverridesCleared(currentLayout, {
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

  const candidate = {
    templateId: currentLayout.templateId,
    templateVersion: currentLayout.templateVersion,
    pageSize: values.pageSize,
    fontId: values.fontId,
    fontSizePt: values.fontSizePt.trim().length > 0 ? fontSizeNum : Number.NaN,
    marginMm: values.marginMm.trim().length > 0 ? marginNum : Number.NaN,
    spacing: values.spacing,
    ...(Object.keys(overrideCandidate).length > 0 ? { spacingOverrides: overrideCandidate } : {}),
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
    } else if (head === 'accent' && !accentError) {
      accentError = `Accent colour must be one of: ${ACCENT_COLOR_IDS.join(', ')}`;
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
