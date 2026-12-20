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
} from '../../modules/core';
import type { AccentColorId, ApprovedFontId, LayoutSettings } from '../../modules/core';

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
  readonly accent: string;
}

export interface FormattingSettingsFieldErrors {
  readonly pageSize?: string;
  readonly fontId?: string;
  readonly fontSizePt?: string;
  readonly marginMm?: string;
  readonly spacing?: string;
  readonly accent?: string;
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
    accent: layout.accent,
  };
}

export function restoreDefaultFormattingSettings(currentLayout: LayoutSettings): LayoutSettings {
  const defaults = createDefaultLayoutSettings();
  return {
    ...defaults,
    templateId: currentLayout.templateId,
    templateVersion: currentLayout.templateVersion,
  };
}

export function validateFormattingSettings(
  currentLayout: LayoutSettings,
  values: FormattingSettingsFormValues,
): FormattingSettingsValidationResult {
  const fontSizeNum = Number(values.fontSizePt.trim());
  const marginNum = Number(values.marginMm.trim());

  const candidate = {
    templateId: currentLayout.templateId,
    templateVersion: currentLayout.templateVersion,
    pageSize: values.pageSize,
    fontId: values.fontId,
    fontSizePt: values.fontSizePt.trim().length > 0 ? fontSizeNum : Number.NaN,
    marginMm: values.marginMm.trim().length > 0 ? marginNum : Number.NaN,
    spacing: values.spacing,
    accent: values.accent,
  };

  const parsed = layoutSettingsSchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, layout: parsed.data };
  }

  let pageSizeError: string | undefined;
  let fontIdError: string | undefined;
  let fontSizePtError: string | undefined;
  let marginMmError: string | undefined;
  let spacingError: string | undefined;
  let accentError: string | undefined;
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
      ...(accentError ? { accent: accentError } : {}),
      ...(rootError ? { root: rootError } : {}),
    },
  };
}
