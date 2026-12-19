import type {
  LayoutSettings,
  ResumeDocument,
  SourceOverride,
  TemplateId,
} from '../../modules/core';
import {
  defaultTemplateRegistry,
  type TemplateRegistry,
  type TemplateSyntheticPreview,
} from '../../modules/templates';

export type SyntheticTemplatePreview = TemplateSyntheticPreview;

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

  return {
    kind: 'applied',
    nextLayout: {
      ...document.layout,
      templateId: lookup.template.metadata.id,
      templateVersion: lookup.template.metadata.version,
    },
  };
}
