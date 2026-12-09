import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import {
  CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT,
  type ExpectedTextAnchor,
  type ExpectedTextModel,
} from './expectedTextModel';
import type { NormalizedExtractedPdf } from './textNormalizer';

export const HEADINGS_RULE_ID = 'ats.section-headings';

export const RECOGNIZED_ATS_HEADINGS: ReadonlySet<string> = new Set([
  'summary',
  'professional summary',
  'profile',
  'experience',
  'work experience',
  'professional experience',
  'employment',
  'employment history',
  'education',
  'skills',
  'technical skills',
  'core competencies',
  'projects',
  'selected projects',
  'certifications',
  'licenses and certifications',
  'achievements',
  'awards',
  'honors',
  'languages',
  'publications',
  'research',
  'volunteer experience',
  'leadership',
]);

export interface HeadingsEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly checkedHeadings: readonly ExpectedTextAnchor[];
  readonly missingHeadings: readonly ExpectedTextAnchor[];
  readonly unusualHeadings: readonly ExpectedTextAnchor[];
}

/**
 * Checks whether visible section headings are extractable and use recognizable
 * ATS-standard labels. Warns on unusual headings and never silently assumes
 * custom LaTeX mode headings are ATS-compliant.
 */
export function evaluateSectionHeadings(
  expected: ExpectedTextModel,
  normalizedPdf: NormalizedExtractedPdf,
): HeadingsEvaluation {
  const checkedHeadings = expected.anchors.filter((anchor) => anchor.category === 'heading');
  const missingHeadings: ExpectedTextAnchor[] = [];
  const unusualHeadings: ExpectedTextAnchor[] = [];

  for (const heading of checkedHeadings) {
    if (!normalizedPdf.fullMatchText.includes(heading.normalizedText)) {
      missingHeadings.push(heading);
    }
    if (!RECOGNIZED_ATS_HEADINGS.has(heading.normalizedText)) {
      unusualHeadings.push(heading);
    }
  }

  if (expected.sourceMode === 'custom') {
    const caveat = expected.caveat ?? CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT;
    if (missingHeadings.length > 0 || unusualHeadings.length > 0) {
      const parts: string[] = [];
      if (missingHeadings.length > 0) {
        parts.push(`Missing headings: ${missingHeadings.map((h) => h.rawText).join(', ')}`);
      }
      if (unusualHeadings.length > 0) {
        parts.push(`Unusual headings: ${unusualHeadings.map((h) => h.rawText).join(', ')}`);
      }
      const ruleResult = validationRuleResultSchema.parse({
        ruleId: HEADINGS_RULE_ID,
        status: 'warn',
        severity: 'warning',
        message: 'Custom LaTeX mode contains missing or unusual section headings.',
        evidence: parts.join('; '),
        caveat,
      });
      return { ruleResult, checkedHeadings, missingHeadings, unusualHeadings };
    }

    // Never silently assume custom LaTeX headings are compliant from structured metadata alone.
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: HEADINGS_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message:
        'Custom LaTeX mode is active; hand-edited headings are not silently assumed ATS-compliant.',
      caveat,
    });
    return { ruleResult, checkedHeadings, missingHeadings, unusualHeadings };
  }

  if (checkedHeadings.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: HEADINGS_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'No visible section headings to validate.',
    });
    return { ruleResult, checkedHeadings, missingHeadings, unusualHeadings };
  }

  if (missingHeadings.length > 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: HEADINGS_RULE_ID,
      status: 'fail',
      severity: 'error',
      message: `${missingHeadings.length} expected section heading(s) were not found in extracted PDF text.`,
      evidence: `Missing headings: ${missingHeadings.map((h) => h.rawText).join(', ')}`,
    });
    return { ruleResult, checkedHeadings, missingHeadings, unusualHeadings };
  }

  if (unusualHeadings.length > 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: HEADINGS_RULE_ID,
      status: 'warn',
      severity: 'warning',
      message: `Found ${unusualHeadings.length} non-standard section heading(s) that some ATS parsers may not classify reliably.`,
      evidence: `Unusual headings: ${unusualHeadings.map((h) => h.rawText).join(', ')}`,
    });
    return { ruleResult, checkedHeadings, missingHeadings, unusualHeadings };
  }

  const ruleResult = validationRuleResultSchema.parse({
    ruleId: HEADINGS_RULE_ID,
    status: 'pass',
    severity: 'info',
    message: `All ${checkedHeadings.length} visible section heading(s) are readable and use recognizable ATS labels.`,
  });
  return { ruleResult, checkedHeadings, missingHeadings, unusualHeadings };
}
