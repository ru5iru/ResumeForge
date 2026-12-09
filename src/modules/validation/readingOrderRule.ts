import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import type { ExpectedTextAnchor, ExpectedTextModel } from './expectedTextModel';
import type { NormalizedExtractedPdf } from './textNormalizer';

export const READING_ORDER_RULE_ID = 'ats.reading-order';

const MAX_EVIDENCE_ITEMS = 4;
const MAX_EVIDENCE_CHARS = 950;

export interface ReadingOrderInversion {
  readonly expectedBefore: ExpectedTextAnchor;
  readonly expectedAfter: ExpectedTextAnchor;
  readonly beforeOffset: number;
  readonly afterOffset: number;
  readonly beforePage: number;
  readonly afterPage: number;
}

export interface ReadingOrderEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly checkedAnchorCount: number;
  readonly inversions: readonly ReadingOrderInversion[];
}

interface PageSpan {
  readonly pageNumber: number;
  readonly startOffset: number;
  readonly endOffset: number;
}

function buildPageStream(normalizedPdf: NormalizedExtractedPdf): {
  readonly combined: string;
  readonly spans: readonly PageSpan[];
} {
  const parts: string[] = [];
  const spans: PageSpan[] = [];
  let cursor = 0;

  for (const page of normalizedPdf.pages) {
    if (page.matchText.length === 0) {
      continue;
    }
    if (parts.length > 0) {
      parts.push(' ');
      cursor += 1;
    }
    const startOffset = cursor;
    parts.push(page.matchText);
    cursor += page.matchText.length;
    spans.push({
      pageNumber: page.pageNumber,
      startOffset,
      endOffset: cursor,
    });
  }

  return { combined: parts.join(''), spans };
}

function pageForOffset(offset: number, spans: readonly PageSpan[]): number {
  for (const span of spans) {
    if (offset >= span.startOffset && offset < span.endOffset) {
      return span.pageNumber;
    }
  }
  return spans[spans.length - 1]?.pageNumber ?? 1;
}

function formatInversionEvidence(inversions: readonly ReadingOrderInversion[]): string {
  const shown = inversions
    .slice(0, MAX_EVIDENCE_ITEMS)
    .map(
      (inv) =>
        `"${inv.expectedAfter.label}" (page ${inv.afterPage}) appeared before "${inv.expectedBefore.label}" (page ${inv.beforePage})`,
    );
  const remaining = inversions.length - shown.length;
  const suffix = remaining > 0 ? `; and ${remaining} more` : '';
  const combined = `Out-of-order extracted text — ${shown.join('; ')}${suffix}`;
  return combined.length <= MAX_EVIDENCE_CHARS
    ? combined
    : `${combined.slice(0, MAX_EVIDENCE_CHARS - 1)}…`;
}

/**
 * Verifies that matched expected anchors appear in monotonic reading order
 * across extracted PDF pages. Flags deliberately swapped sections, entries,
 * or multi-column reading-order inversions with concrete page-level evidence.
 */
export function evaluateReadingOrder(
  expected: ExpectedTextModel,
  normalizedPdf: NormalizedExtractedPdf,
): ReadingOrderEvaluation {
  const { combined, spans } = buildPageStream(normalizedPdf);

  const located: Array<{
    readonly anchor: ExpectedTextAnchor;
    readonly offset: number;
    readonly page: number;
  }> = [];

  for (const anchor of expected.anchors) {
    const offset = combined.indexOf(anchor.normalizedText);
    if (offset !== -1) {
      located.push({
        anchor,
        offset,
        page: pageForOffset(offset, spans),
      });
    }
  }

  if (located.length < 2) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: READING_ORDER_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'Fewer than two matched text anchors available to verify reading order.',
      ...(expected.caveat ? { caveat: expected.caveat } : {}),
    });
    return {
      ruleResult,
      checkedAnchorCount: located.length,
      inversions: [],
    };
  }

  const inversions: ReadingOrderInversion[] = [];
  let highWater = located[0]!;

  for (let i = 1; i < located.length; i += 1) {
    const current = located[i]!;
    if (current.offset < highWater.offset) {
      inversions.push({
        expectedBefore: highWater.anchor,
        expectedAfter: current.anchor,
        beforeOffset: highWater.offset,
        afterOffset: current.offset,
        beforePage: highWater.page,
        afterPage: current.page,
      });
    } else {
      highWater = current;
    }
  }

  if (inversions.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: READING_ORDER_RULE_ID,
      status: 'pass',
      severity: 'info',
      message: `All ${located.length} matched anchors appear in expected reading order across ${normalizedPdf.pageCount} page(s).`,
      ...(expected.caveat ? { caveat: expected.caveat } : {}),
    });
    return {
      ruleResult,
      checkedAnchorCount: located.length,
      inversions,
    };
  }

  const isCustom = expected.sourceMode === 'custom';
  const ruleResult = validationRuleResultSchema.parse({
    ruleId: READING_ORDER_RULE_ID,
    status: isCustom ? 'warn' : 'fail',
    severity: isCustom ? 'warning' : 'error',
    message: `Detected ${inversions.length} reading-order inversion(s) across extracted PDF text.`,
    evidence: formatInversionEvidence(inversions),
    ...(expected.caveat ? { caveat: expected.caveat } : {}),
  });

  return {
    ruleResult,
    checkedAnchorCount: located.length,
    inversions,
  };
}
