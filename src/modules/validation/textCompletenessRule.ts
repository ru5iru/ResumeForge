import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import type { ExpectedTextAnchor, ExpectedTextModel } from './expectedTextModel';
import type { NormalizedExtractedPdf } from './textNormalizer';

export const TEXT_COMPLETENESS_RULE_ID = 'ats.text-completeness';

const MAX_EVIDENCE_ITEMS = 5;
const MAX_EXCERPT_CHARS = 80;
const MAX_EVIDENCE_CHARS = 950;

export interface AnchorMatchOutcome {
  readonly anchor: ExpectedTextAnchor;
  readonly found: boolean;
  readonly matchIndex: number;
}

export interface TextCompletenessEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly totalExpected: number;
  readonly matchedCount: number;
  readonly missingAnchors: readonly ExpectedTextAnchor[];
  readonly outcomes: readonly AnchorMatchOutcome[];
}

function sanitizeEvidenceFragment(text: string): string {
  const singleLine = text
    .replace(/[\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (singleLine.length <= MAX_EXCERPT_CHARS) {
    return singleLine;
  }
  return `${singleLine.slice(0, MAX_EXCERPT_CHARS - 1)}…`;
}

function buildMissingEvidence(missingAnchors: readonly ExpectedTextAnchor[]): string {
  const shown = missingAnchors
    .slice(0, MAX_EVIDENCE_ITEMS)
    .map((anchor) => `${anchor.label}: "${sanitizeEvidenceFragment(anchor.rawText)}"`);
  const remaining = missingAnchors.length - shown.length;
  const suffix = remaining > 0 ? `; and ${remaining} more` : '';
  const combined = `Missing expected tokens — ${shown.join('; ')}${suffix}`;
  return combined.length <= MAX_EVIDENCE_CHARS
    ? combined
    : `${combined.slice(0, MAX_EVIDENCE_CHARS - 1)}…`;
}

/**
 * Checks that every expected contact field, visible section heading, entry, and
 * bullet anchor from `ExpectedTextModel` is present in the normalized extracted
 * PDF text. Never invents expected content when no anchors exist.
 */
export function evaluateTextCompleteness(
  expected: ExpectedTextModel,
  normalizedPdf: NormalizedExtractedPdf,
): TextCompletenessEvaluation {
  if (expected.anchors.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: TEXT_COMPLETENESS_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'No visible structured fields to check for text completeness.',
      ...(expected.caveat ? { caveat: expected.caveat } : {}),
    });
    return {
      ruleResult,
      totalExpected: 0,
      matchedCount: 0,
      missingAnchors: [],
      outcomes: [],
    };
  }

  const haystack = normalizedPdf.fullMatchText;
  const outcomes: AnchorMatchOutcome[] = [];
  const missingAnchors: ExpectedTextAnchor[] = [];

  for (const anchor of expected.anchors) {
    const matchIndex = haystack.indexOf(anchor.normalizedText);
    const found = matchIndex !== -1;
    outcomes.push({ anchor, found, matchIndex });
    if (!found) {
      missingAnchors.push(anchor);
    }
  }

  const totalExpected = expected.anchors.length;
  const matchedCount = totalExpected - missingAnchors.length;

  if (missingAnchors.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: TEXT_COMPLETENESS_RULE_ID,
      status: 'pass',
      severity: 'info',
      message: `All ${totalExpected} expected contact, heading, entry, and bullet anchors were found in extracted PDF text.`,
      ...(expected.caveat ? { caveat: expected.caveat } : {}),
    });
    return {
      ruleResult,
      totalExpected,
      matchedCount,
      missingAnchors,
      outcomes,
    };
  }

  const isCustomMode = expected.sourceMode === 'custom';
  const ruleResult = validationRuleResultSchema.parse({
    ruleId: TEXT_COMPLETENESS_RULE_ID,
    status: isCustomMode ? 'warn' : 'fail',
    severity: isCustomMode ? 'warning' : 'error',
    message: `${missingAnchors.length} of ${totalExpected} expected text anchors were missing from extracted PDF text.`,
    evidence: buildMissingEvidence(missingAnchors),
    ...(expected.caveat ? { caveat: expected.caveat } : {}),
  });

  return {
    ruleResult,
    totalExpected,
    matchedCount,
    missingAnchors,
    outcomes,
  };
}
