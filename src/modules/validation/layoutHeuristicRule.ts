import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import type { ExtractedPdfText, ExtractedTextItem } from './pdfTextExtractor';

export const LAYOUT_HEURISTIC_RULE_ID = 'ats.layout-geometry';

export type LayoutFindingKind = 'multi-column' | 'overlap' | 'high-density';

export interface LayoutFinding {
  readonly kind: LayoutFindingKind;
  readonly pageNumber: number;
  readonly detail: string;
}

export interface LayoutHeuristicEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly assessedPages: number;
  readonly findings: readonly LayoutFinding[];
}

const MIN_MULTI_COLUMN_LINES = 3;
const MIN_COLUMN_TEXT_CHARS = 12;
const MAX_DENSITY_RATIO = 0.65;
const MAX_PAGE_NON_WS_CHARS = 4500;
const MAX_EVIDENCE_CHARS = 950;

function hasUsableGeometry(item: ExtractedTextItem): boolean {
  return (
    item.text.trim().length > 0 &&
    Number.isFinite(item.x) &&
    Number.isFinite(item.y) &&
    Number.isFinite(item.width) &&
    Number.isFinite(item.height) &&
    item.width > 0 &&
    item.height > 0
  );
}

function boxesOverlapSignificantly(a: ExtractedTextItem, b: ExtractedTextItem): boolean {
  const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (overlapX <= 2 || overlapY <= 2) {
    return false;
  }
  const minWidth = Math.min(a.width, b.width);
  const minHeight = Math.min(a.height, b.height);
  return overlapX > minWidth * 0.25 && overlapY > minHeight * 0.35;
}

/**
 * Evaluates extracted PDF text coordinates for multi-column layouts, overlapping
 * text bounding boxes, and excessive page text density. Marks uncertain or
 * missing geometry as `not_assessed` rather than assuming pass or fail.
 */
export function evaluateLayoutHeuristic(extracted: ExtractedPdfText): LayoutHeuristicEvaluation {
  const findings: LayoutFinding[] = [];
  let assessedPages = 0;

  for (const page of extracted.pages) {
    if (page.width <= 0 || page.height <= 0) {
      continue;
    }

    const geomItems = page.items.filter(hasUsableGeometry);
    if (geomItems.length < 2) {
      continue;
    }
    assessedPages += 1;

    // 1. Overlapping bounding boxes
    let overlapCount = 0;
    let firstOverlapDetail = '';
    for (let i = 0; i < geomItems.length; i += 1) {
      for (let j = i + 1; j < geomItems.length; j += 1) {
        const a = geomItems[i]!;
        const b = geomItems[j]!;
        if (boxesOverlapSignificantly(a, b)) {
          overlapCount += 1;
          if (!firstOverlapDetail) {
            firstOverlapDetail = `"${a.text.trim().slice(0, 30)}" overlaps "${b.text.trim().slice(0, 30)}"`;
          }
        }
      }
    }
    if (overlapCount > 0) {
      findings.push({
        kind: 'overlap',
        pageNumber: page.pageNumber,
        detail: `Page ${page.pageNumber}: ${overlapCount} overlapping text box pair(s) (${firstOverlapDetail})`,
      });
    }

    // 2. Multi-column heuristic: >= 3 baselines with substantive left and right column blocks
    const rows = new Map<number, ExtractedTextItem[]>();
    for (const item of geomItems) {
      const bucket = Math.round(item.y / 4) * 4;
      const list = rows.get(bucket);
      if (list) {
        list.push(item);
      } else {
        rows.set(bucket, [item]);
      }
    }

    let twoColumnRows = 0;
    const midLeftBound = page.width * 0.45;
    const midRightBound = page.width * 0.5;
    const minGutter = page.width * 0.05;

    for (const rowItems of rows.values()) {
      const leftItems = rowItems.filter((it) => it.x < midLeftBound);
      const rightItems = rowItems.filter((it) => it.x >= midRightBound);
      if (leftItems.length === 0 || rightItems.length === 0) {
        continue;
      }

      const leftMaxX = Math.max(...leftItems.map((it) => it.x + it.width));
      const rightMinX = Math.min(...rightItems.map((it) => it.x));
      if (rightMinX - leftMaxX < minGutter) {
        continue;
      }

      const leftChars = leftItems.map((it) => it.text.trim()).join(' ').length;
      const rightChars = rightItems.map((it) => it.text.trim()).join(' ').length;
      if (leftChars >= MIN_COLUMN_TEXT_CHARS && rightChars >= MIN_COLUMN_TEXT_CHARS) {
        twoColumnRows += 1;
      }
    }

    if (twoColumnRows >= MIN_MULTI_COLUMN_LINES) {
      findings.push({
        kind: 'multi-column',
        pageNumber: page.pageNumber,
        detail: `Page ${page.pageNumber}: detected ${twoColumnRows} parallel two-column text rows`,
      });
    }

    // 3. Page density heuristic
    const totalBoxArea = geomItems.reduce((sum, item) => sum + item.width * item.height, 0);
    const pageArea = page.width * page.height;
    const densityRatio = totalBoxArea / pageArea;
    const pageNonWsChars = page.text.replace(/\s+/g, '').length;

    if (densityRatio > MAX_DENSITY_RATIO || pageNonWsChars > MAX_PAGE_NON_WS_CHARS) {
      findings.push({
        kind: 'high-density',
        pageNumber: page.pageNumber,
        detail: `Page ${page.pageNumber}: high text density (${Math.round(densityRatio * 100)}% coverage, ${pageNonWsChars} chars)`,
      });
    }
  }

  if (assessedPages === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: LAYOUT_HEURISTIC_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message:
        'PDF text geometry is uncertain or incomplete; multi-column, overlap, and density heuristics could not be assessed.',
    });
    return {
      ruleResult,
      assessedPages,
      findings,
    };
  }

  if (findings.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: LAYOUT_HEURISTIC_RULE_ID,
      status: 'pass',
      severity: 'info',
      message: `Single-column geometry and text density look healthy across ${assessedPages} assessed page(s).`,
    });
    return {
      ruleResult,
      assessedPages,
      findings,
    };
  }

  const evidenceRaw = findings.map((f) => f.detail).join('; ');
  const evidence =
    evidenceRaw.length <= MAX_EVIDENCE_CHARS
      ? evidenceRaw
      : `${evidenceRaw.slice(0, MAX_EVIDENCE_CHARS - 1)}…`;

  const ruleResult = validationRuleResultSchema.parse({
    ruleId: LAYOUT_HEURISTIC_RULE_ID,
    status: 'warn',
    severity: 'warning',
    message: `Layout geometry heuristic flagged ${findings.length} potential ATS readability issue(s).`,
    evidence,
  });

  return {
    ruleResult,
    assessedPages,
    findings,
  };
}
