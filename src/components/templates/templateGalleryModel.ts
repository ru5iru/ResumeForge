import {
  DEFAULT_LAYOUT_SETTINGS,
  type LayoutSettings,
  type ResumeDocument,
  type SourceOverride,
  type TemplateId,
} from '../../modules/core';
import {
  defaultTemplateRegistry,
  type TemplateDefaultLayout,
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

export type TemplateSelectionOutcome =
  | {
      readonly kind: 'applied';
      readonly nextLayout: LayoutSettings;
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
 * for any layout field still sitting at the previous template's defaults, while
 * preserving fields the user explicitly customized.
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

  return {
    kind: 'applied',
    nextLayout: {
      ...document.layout,
      templateId: lookup.template.metadata.id,
      templateVersion: lookup.template.metadata.version,
      fontSizePt:
        document.layout.fontSizePt === prevDefaults.fontSizePt
          ? nextDefaults.fontSizePt
          : document.layout.fontSizePt,
      marginMm:
        document.layout.marginMm === prevDefaults.marginMm
          ? nextDefaults.marginMm
          : document.layout.marginMm,
      spacing:
        document.layout.spacing === prevDefaults.spacing
          ? nextDefaults.spacing
          : document.layout.spacing,
    },
  };
}
