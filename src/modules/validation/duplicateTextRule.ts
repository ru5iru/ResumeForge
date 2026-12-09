import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import type { ExpectedTextAnchor, ExpectedTextModel } from './expectedTextModel';
import type { NormalizedExtractedPdf } from './textNormalizer';

export const DUPLICATE_TEXT_RULE_ID = 'ats.duplicate-text';

const MIN_DUPLICATE_CHECK_LENGTH = 15;
const MAX_EVIDENCE_ITEMS = 4;
const MAX_EXCERPT_CHARS = 70;
const MAX_EVIDENCE_CHARS = 950;

export interface UnexpectedDuplicateFinding {
  readonly anchor: ExpectedTextAnchor;
  readonly expectedCount: number;
  readonly actualCount: number;
}

export interface DuplicateTextEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly checkedUniqueAnchors: number;
  readonly unexpectedDuplicates: readonly UnexpectedDuplicateFinding[];
}

function countNonOverlappingOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) {
    return 0;
  }
  let count = 0;
  let searchFrom = 0;
  while (searchFrom <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, searchFrom);
    if (idx === -1) {
      break;
    }
    count += 1;
    searchFrom = idx + needle.length;
  }
  return count;
}

function formatDuplicateEvidence(findings: readonly UnexpectedDuplicateFinding[]): string {
  const shown = findings.slice(0, MAX_EVIDENCE_ITEMS).map((f) => {
    const excerpt =
      f.anchor.rawText.length <= MAX_EXCERPT_CHARS
        ? f.anchor.rawText
        : `${f.anchor.rawText.slice(0, MAX_EXCERPT_CHARS - 1)}…`;
    return `${f.anchor.label} ("${excerpt}"): expected ${f.expectedCount}x, extracted ${f.actualCount}x`;
  });
  const remaining = findings.length - shown.length;
  const suffix = remaining > 0 ? `; and ${remaining} more` : '';
  const combined = `Unexpected repeated PDF text — ${shown.join('; ')}${suffix}`;
  return combined.length <= MAX_EVIDENCE_CHARS
    ? combined
    : `${combined.slice(0, MAX_EVIDENCE_CHARS - 1)}…`;
}

/**
 * Heuristic check for unexpected repeated text in extracted PDF output
 * (e.g., fake-bold double-printed text layers or duplicated template blocks).
 * Compares extracted occurrence count against expected count from structured
 * entries so legitimate repeated entries are never labeled as failures.
 */
export function evaluateDuplicateText(
  expected: ExpectedTextModel,
  normalizedPdf: NormalizedExtractedPdf,
): DuplicateTextEvaluation {
  const expectedCounts = new Map<string, { readonly anchor: ExpectedTextAnchor; count: number }>();

  for (const anchor of expected.anchors) {
    if (anchor.normalizedText.length < MIN_DUPLICATE_CHECK_LENGTH) {
      continue;
    }
    const existing = expectedCounts.get(anchor.normalizedText);
    if (existing) {
      existing.count += 1;
    } else {
      expectedCounts.set(anchor.normalizedText, { anchor, count: 1 });
    }
  }

  if (expectedCounts.size === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: DUPLICATE_TEXT_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'No sufficiently long expected text anchors available for duplicate-text detection.',
      ...(expected.caveat ? { caveat: expected.caveat } : {}),
    });
    return {
      ruleResult,
      checkedUniqueAnchors: 0,
      unexpectedDuplicates: [],
    };
  }

  const unexpectedDuplicates: UnexpectedDuplicateFinding[] = [];
  for (const [normalizedText, entry] of expectedCounts.entries()) {
    // Count expected occurrences across all expected anchors (including longer anchors that
    // legitimately contain this phrase, e.g. "Software Engineer" inside "Senior Software Engineer").
    let expectedTotal = 0;
    for (const anchor of expected.anchors) {
      expectedTotal += countNonOverlappingOccurrences(anchor.normalizedText, normalizedText);
    }
    const baseline = Math.max(entry.count, expectedTotal);
    const actualCount = countNonOverlappingOccurrences(normalizedPdf.fullMatchText, normalizedText);
    if (actualCount > baseline) {
      unexpectedDuplicates.push({
        anchor: entry.anchor,
        expectedCount: baseline,
        actualCount,
      });
    }
  }

  if (unexpectedDuplicates.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: DUPLICATE_TEXT_RULE_ID,
      status: 'pass',
      severity: 'info',
      message: `Checked ${expectedCounts.size} expected text anchor(s); no unexpected PDF text duplication detected.`,
      ...(expected.caveat ? { caveat: expected.caveat } : {}),
    });
    return {
      ruleResult,
      checkedUniqueAnchors: expectedCounts.size,
      unexpectedDuplicates,
    };
  }

  // Always emit warning (never silent hard failure) because duplicate detection is heuristic.
  const ruleResult = validationRuleResultSchema.parse({
    ruleId: DUPLICATE_TEXT_RULE_ID,
    status: 'warn',
    severity: 'warning',
    message: `Detected ${unexpectedDuplicates.length} unexpected repeated text segment(s) in extracted PDF text.`,
    evidence: formatDuplicateEvidence(unexpectedDuplicates),
    ...(expected.caveat ? { caveat: expected.caveat } : {}),
  });

  return {
    ruleResult,
    checkedUniqueAnchors: expectedCounts.size,
    unexpectedDuplicates,
  };
}
