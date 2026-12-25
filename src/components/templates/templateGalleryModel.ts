import {
  DEFAULT_LAYOUT_SETTINGS,
  SPACING_OVERRIDE_KEYS,
  type LayoutSettings,
  type ResumeDocument,
  type SourceOverride,
  type TemplateId,
} from '../../modules/core';
import {
  defaultTemplateRegistry,
  FULL_TEMPLATE_OPTIONS_MANIFEST,
  type TemplateDefaultLayout,
  type TemplateOptionsManifest,
  type TemplateRegistry,
  type TemplateSyntheticPreview,
} from '../../modules/templates';

export type SyntheticTemplatePreview = TemplateSyntheticPreview;

const FALLBACK_TEMPLATE_DEFAULTS: TemplateDefaultLayout = {
  fontSizePt: DEFAULT_LAYOUT_SETTINGS.fontSizePt,
  marginMm: DEFAULT_LAYOUT_SETTINGS.marginMm,
  spacing: DEFAULT_LAYOUT_SETTINGS.spacing,
};

export const SYNTHETIC_TEMPLATE_PREVIEWS: Readonly<Record<TemplateId, SyntheticTemplatePreview>> =
  Object.fromEntries(
    defaultTemplateRegistry.list().map((meta) => [meta.id, meta.syntheticPreview]),
  ) as Readonly<Record<TemplateId, SyntheticTemplatePreview>>;

export function getTemplateOptionsManifest(
  templateId: TemplateId,
  registry: TemplateRegistry = defaultTemplateRegistry,
): TemplateOptionsManifest {
  const lookup = registry.get(templateId);
  if (!lookup.ok) {
    return FULL_TEMPLATE_OPTIONS_MANIFEST;
  }
  return lookup.template.metadata.supportedOptions ?? FULL_TEMPLATE_OPTIONS_MANIFEST;
}

export type TemplateSelectionOutcome =
  | {
      readonly kind: 'applied';
      readonly nextLayout: LayoutSettings;
      readonly resetOptions: readonly string[];
      readonly resetNotice: string | null;
    }
  | {
      readonly kind: 'requires_custom_source_confirmation';
      readonly targetTemplateId: TemplateId;
      readonly targetTemplateVersion: string;
      readonly reason: string;
    }
  | {
      readonly kind: 'error';
      readonly message: string;
    };

/**
 * Evaluates switching a resume's template without mutating resume content
 * and without silently overriding an active custom LaTeX source mode.
 *
 * Adopts the target template's `defaultLayout` (`fontSizePt`, `marginMm`, `spacing`)
 * for any layout field still sitting at the previous template's defaults, preserves
 * compatible user customizations, and clamps/resets any option not supported by the
 * target template's `supportedOptions` manifest while returning a clear notice.
 */
export function evaluateTemplateSelection(
  document: ResumeDocument,
  targetTemplateId: TemplateId,
  sourceOverride?: SourceOverride | null,
  registry: TemplateRegistry = defaultTemplateRegistry,
): TemplateSelectionOutcome {
  const lookup = registry.get(targetTemplateId);
  if (!lookup.ok) {
    return { kind: 'error', message: lookup.error.message };
  }

  if (sourceOverride && sourceOverride.mode === 'custom') {
    return {
      kind: 'requires_custom_source_confirmation',
      targetTemplateId: lookup.template.metadata.id,
      targetTemplateVersion: lookup.template.metadata.version,
      reason:
        'This resume currently uses custom LaTeX source. Switching templates will not overwrite your custom source unless you explicitly confirm regenerating from structured fields.',
    };
  }

  const prevLookup = registry.get(document.layout.templateId);
  const prevDefaults =
    (prevLookup.ok ? prevLookup.template.metadata.defaultLayout : undefined) ??
    FALLBACK_TEMPLATE_DEFAULTS;
  const nextDefaults = lookup.template.metadata.defaultLayout ?? FALLBACK_TEMPLATE_DEFAULTS;
  const manifest = lookup.template.metadata.supportedOptions ?? FULL_TEMPLATE_OPTIONS_MANIFEST;

  const resetOptions: string[] = [];

  let pageSize = document.layout.pageSize;
  if (!manifest.pageSizes.includes(pageSize)) {
    const next = manifest.pageSizes[0] ?? DEFAULT_LAYOUT_SETTINGS.pageSize;
    resetOptions.push(`Page size (${pageSize} → ${next})`);
    pageSize = next;
  }

  let fontId = document.layout.fontId;
  if (!manifest.fontIds.includes(fontId)) {
    const next = manifest.fontIds[0] ?? DEFAULT_LAYOUT_SETTINGS.fontId;
    resetOptions.push(`Font (${fontId} → ${next})`);
    fontId = next;
  }

  let fontSizePt =
    document.layout.fontSizePt === prevDefaults.fontSizePt
      ? nextDefaults.fontSizePt
      : document.layout.fontSizePt;
  if (fontSizePt < manifest.fontSizePt.min || fontSizePt > manifest.fontSizePt.max) {
    const clamped = Math.min(
      manifest.fontSizePt.max,
      Math.max(manifest.fontSizePt.min, fontSizePt),
    );
    resetOptions.push(`Font size (${fontSizePt} pt → ${clamped} pt)`);
    fontSizePt = clamped;
  }

  let marginMm =
    document.layout.marginMm === prevDefaults.marginMm
      ? nextDefaults.marginMm
      : document.layout.marginMm;
  if (marginMm < manifest.marginMm.min || marginMm > manifest.marginMm.max) {
    const clamped = Math.min(manifest.marginMm.max, Math.max(manifest.marginMm.min, marginMm));
    resetOptions.push(`Margins (${marginMm} mm → ${clamped} mm)`);
    marginMm = clamped;
  }

  let spacing =
    document.layout.spacing === prevDefaults.spacing
      ? nextDefaults.spacing
      : document.layout.spacing;
  if (!manifest.spacings.includes(spacing)) {
    const next = manifest.spacings.includes(nextDefaults.spacing)
      ? nextDefaults.spacing
      : (manifest.spacings[0] ?? DEFAULT_LAYOUT_SETTINGS.spacing);
    resetOptions.push(`Spacing (${spacing} → ${next})`);
    spacing = next;
  }

  let accent = document.layout.accent;
  if (!manifest.accents.includes(accent)) {
    const next = manifest.accents[0] ?? DEFAULT_LAYOUT_SETTINGS.accent;
    resetOptions.push(`Accent colour (${accent} → ${next})`);
    accent = next;
  }

  let spacingOverrides = document.layout.spacingOverrides;
  if (spacingOverrides && manifest.spacingLimits) {
    const clamped: Record<string, number | undefined> = { ...spacingOverrides };
    for (const key of SPACING_OVERRIDE_KEYS) {
      const value = spacingOverrides[key];
      const limit = manifest.spacingLimits[key];
      if (value !== undefined && limit && (value < limit.min || value > limit.max)) {
        const next = Math.min(limit.max, Math.max(limit.min, value));
        resetOptions.push(`Custom spacing ${key} (${value} → ${next})`);
        clamped[key] = next;
      }
    }
    spacingOverrides = clamped as typeof spacingOverrides;
  }

  let sectionSpacing = document.layout.sectionSpacing;
  if (sectionSpacing && manifest.spacingLimits) {
    const clamped: Record<
      string,
      { gapAbovePt?: number | undefined; entryGapPt?: number | undefined }
    > = {};
    let changed = false;
    for (const [sectionKey, entry] of Object.entries(sectionSpacing)) {
      const next: { gapAbovePt?: number | undefined; entryGapPt?: number | undefined } = {
        ...entry,
      };
      for (const [field, limitKey] of [
        ['gapAbovePt', 'sectionGapPt'],
        ['entryGapPt', 'entryGapPt'],
      ] as const) {
        const value = entry[field];
        const limit = manifest.spacingLimits[limitKey];
        if (value !== undefined && limit && (value < limit.min || value > limit.max)) {
          next[field] = Math.min(limit.max, Math.max(limit.min, value));
          changed = true;
        }
      }
      clamped[sectionKey] = next;
    }
    if (changed) {
      resetOptions.push('Custom spacing by section (adjusted to the template limits)');
      sectionSpacing = clamped;
    }
  }

  const resetNotice =
    resetOptions.length > 0
      ? `Adjusted options not supported by ${lookup.template.metadata.name}: ${resetOptions.join(', ')}.`
      : null;

  return {
    kind: 'applied',
    nextLayout: {
      ...document.layout,
      templateId: lookup.template.metadata.id,
      templateVersion: lookup.template.metadata.version,
      pageSize,
      fontId,
      fontSizePt,
      marginMm,
      spacing,
      ...(spacingOverrides ? { spacingOverrides } : {}),
      ...(sectionSpacing ? { sectionSpacing } : {}),
      accent,
    },
    resetOptions,
    resetNotice,
  };
}
