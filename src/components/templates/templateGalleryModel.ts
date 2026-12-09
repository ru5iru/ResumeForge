import type {
  LayoutSettings,
  ResumeDocument,
  SourceOverride,
  TemplateId,
} from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';

export interface SyntheticTemplatePreview {
  readonly id: TemplateId;
  readonly sampleName: string;
  readonly sampleRole: string;
  readonly typographyNote: string;
  readonly sampleLines: readonly string[];
}

export const SYNTHETIC_TEMPLATE_PREVIEWS: Readonly<Record<TemplateId, SyntheticTemplatePreview>> = {
  classic: {
    id: 'classic',
    sampleName: 'Alex Example',
    sampleRole: 'Staff Systems Engineer · Seattle, WA',
    typographyNote: 'Centered serif header with clean horizontal rules',
    sampleLines: ['SUMMARY', 'EXPERIENCE — Northstar Systems (2022–Present)', 'EDUCATION — B.Sc.'],
  },
  modern: {
    id: 'modern',
    sampleName: 'Alex Example',
    sampleRole: 'Staff Systems Engineer • Seattle, WA',
    typographyNote: 'Left-aligned sans-serif header with crisp full-width dividers',
    sampleLines: ['Summary', 'Experience — Northstar Systems', 'Skills — TypeScript, C++, .NET'],
  },
  professional: {
    id: 'professional',
    sampleName: 'ALEX EXAMPLE',
    sampleRole: 'Staff Systems Engineer · Seattle, WA',
    typographyNote: 'Executive small-caps headings with compact density',
    sampleLines: ['EXPERIENCE — Staff Engineer', 'PROJECTS — ResumeForge', 'CERTIFICATIONS'],
  },
  academic: {
    id: 'academic',
    sampleName: 'Alex Example',
    sampleRole: 'Research Scientist · Seattle, WA',
    typographyNote: 'Degree-first education and numbered publications list',
    sampleLines: ['Education — Ph.D., Computer Science', 'Publications [1] Deterministic TeX'],
  },
};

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
): TemplateSelectionOutcome {
  const lookup = defaultTemplateRegistry.get(targetTemplateId);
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
