import { describe, expect, it } from 'vitest';
import { evaluateLayoutHeuristic, LAYOUT_HEURISTIC_RULE_ID } from './layoutHeuristicRule';
import type { ExtractedPdfText } from './pdfTextExtractor';

describe('layoutHeuristicRule (RF-124)', () => {
  it('passes cleanly on a well-spaced single-column layout', () => {
    const singleColumn: ExtractedPdfText = {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          text: 'Ada Lovelace\nExperience\nStaff Engineer — 2022-2026',
          items: [
            { text: 'Ada Lovelace', x: 54, y: 720, width: 140, height: 16, hasEOL: true },
            { text: 'Experience', x: 54, y: 690, width: 90, height: 12, hasEOL: true },
            { text: 'Staff Engineer', x: 54, y: 670, width: 120, height: 11, hasEOL: false },
            { text: '2022-2026', x: 480, y: 670, width: 65, height: 11, hasEOL: true },
          ],
        },
      ],
      fullText: 'Ada Lovelace\nExperience\nStaff Engineer — 2022-2026',
      totalNonWhitespaceChars: 42,
    };

    const evaluation = evaluateLayoutHeuristic(singleColumn);
    expect(evaluation.ruleResult.ruleId).toBe(LAYOUT_HEURISTIC_RULE_ID);
    expect(evaluation.ruleResult.status).toBe('pass');
    expect(evaluation.assessedPages).toBe(1);
    expect(evaluation.findings).toHaveLength(0);
  });

  it('flags two-column and overlapping text box fixtures with page-level evidence', () => {
    const twoColAndOverlap: ExtractedPdfText = {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          text: 'Left column and right column content with overlapping boxes',
          items: [
            // 3 parallel two-column rows
            {
              text: 'Senior Systems Engineer',
              x: 40,
              y: 700,
              width: 180,
              height: 12,
              hasEOL: false,
            },
            {
              text: 'Technical Skills Summary',
              x: 340,
              y: 700,
              width: 180,
              height: 12,
              hasEOL: true,
            },
            {
              text: 'Built offline TeX compiler',
              x: 40,
              y: 680,
              width: 185,
              height: 12,
              hasEOL: false,
            },
            {
              text: 'TypeScript, Rust, WebAssembly',
              x: 340,
              y: 680,
              width: 190,
              height: 12,
              hasEOL: true,
            },
            {
              text: 'Reduced latency by 40 percent',
              x: 40,
              y: 660,
              width: 190,
              height: 12,
              hasEOL: false,
            },
            {
              text: 'Distributed Storage & IndexedDB',
              x: 340,
              y: 660,
              width: 195,
              height: 12,
              hasEOL: true,
            },
            // Overlapping pair
            { text: 'Overlapping Heading', x: 40, y: 600, width: 140, height: 14, hasEOL: false },
            { text: 'Colliding Subtitle', x: 60, y: 602, width: 130, height: 14, hasEOL: true },
          ],
        },
      ],
      fullText: 'Left column and right column content with overlapping boxes',
      totalNonWhitespaceChars: 160,
    };

    const evaluation = evaluateLayoutHeuristic(twoColAndOverlap);
    expect(evaluation.ruleResult.status).toBe('warn');
    expect(evaluation.ruleResult.severity).toBe('warning');
    expect(evaluation.findings.some((f) => f.kind === 'multi-column')).toBe(true);
    expect(evaluation.findings.some((f) => f.kind === 'overlap')).toBe(true);
    expect(evaluation.ruleResult.evidence).toContain('Page 1');
  });

  it('marks uncertain or missing geometry as not_assessed instead of pass or fail', () => {
    const uncertainGeometry: ExtractedPdfText = {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          text: 'Text without valid bounding boxes',
          items: [
            { text: 'Text without', x: 0, y: 0, width: 0, height: 0, hasEOL: false },
            { text: 'valid bounding boxes', x: 0, y: 0, width: 0, height: 0, hasEOL: true },
          ],
        },
      ],
      fullText: 'Text without valid bounding boxes',
      totalNonWhitespaceChars: 29,
    };

    const evaluation = evaluateLayoutHeuristic(uncertainGeometry);
    expect(evaluation.ruleResult.status).toBe('not_assessed');
    expect(evaluation.assessedPages).toBe(0);
    expect(evaluation.findings).toHaveLength(0);
  });
});
