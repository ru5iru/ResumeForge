import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import type { ExpectedTextAnchor, ExpectedTextModel } from './expectedTextModel';
import { normalizeForTokenMatch, type NormalizedExtractedPdf } from './textNormalizer';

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

const WORD_CHAR = /[\p{L}\p{N}]/u;

function cutsWord(left: string | undefined, right: string | undefined): boolean {
  return Boolean(left && right && WORD_CHAR.test(left) && WORD_CHAR.test(right));
}

/** Start offset to end offset of every extracted line within the page stream. */
function lineRanges(
  normalizedPdf: NormalizedExtractedPdf,
  combined: string,
): ReadonlyMap<number, number> {
  const ranges = new Map<number, number>();
  let cursor = 0;
  for (const page of normalizedPdf.pages) {
    for (const line of page.text.split('\n')) {
      const match = normalizeForTokenMatch(line);
      if (!match) continue;
      const start = combined.indexOf(match, cursor);
      if (start === -1) continue;
      ranges.set(start, start + match.length);
      cursor = start + match.length;
    }
  }
  return ranges;
}

/**
 * Offset of the occurrence of `needle` that continues the reading order. A heading
 * that is a whole line somewhere only matches whole lines; otherwise
 * matches that cut a word in half are ignored when possible. The first candidate
 * at or after `from` wins, so text quoted earlier (a skill named in a bullet, a
 * role inside a longer title) does not look like a reordering. With no candidate
 * after `from`, the earliest one is returned and reported as an inversion.
 */
function findInReadingOrder(
  combined: string,
  needle: string,
  lines: ReadonlyMap<number, number>,
  from: number,
  isHeading: boolean,
): number {
  const all: number[] = [];
  for (let at = combined.indexOf(needle); at !== -1; at = combined.indexOf(needle, at + 1)) {
    all.push(at);
  }
  const wholeLines = isHeading ? all.filter((at) => lines.get(at) === at + needle.length) : [];
  const wholeWords = all.filter(
    (at) =>
      !cutsWord(combined[at - 1], needle[0]) &&
      !cutsWord(needle[needle.length - 1], combined[at + needle.length]),
  );
  const candidates = wholeLines.length > 0 ? wholeLines : wholeWords.length > 0 ? wholeWords : all;
  return candidates.find((at) => at >= from) ?? candidates[0] ?? -1;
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

  const lines = lineRanges(normalizedPdf, combined);
  let furthest = 0;

  for (const anchor of expected.anchors) {
    const offset = findInReadingOrder(
      combined,
      anchor.normalizedText,
      lines,
      furthest,
      anchor.category === 'heading',
    );
    if (offset !== -1) {
      furthest = Math.max(furthest, offset);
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
