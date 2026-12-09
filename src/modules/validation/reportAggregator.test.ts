import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import type { ExtractedPdfText } from './pdfTextExtractor';
import {
  aggregateValidationReport,
  ATS_VALIDATION_DISCLAIMER,
  VALIDATION_RULES_VERSION,
} from './reportAggregator';

const SAMPLE_PDF_HASH = 'a'.repeat(64);

function makeSampleResume() {
  const base = createEmptyResumeDocument('Aggregated Report Resume');
  return {
    ...base,
    contact: {
      ...base.contact,
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
    },
    experience: [
      {
        id: createId(),
        role: 'Staff Engineer',
        company: 'Analytical Engine Labs',
        start: { year: 2022, month: 1 },
        current: true,
        bullets: [{ id: createId(), text: 'Built deterministic offline TeX compiler.' }],
      },
    ],
  };
}

describe('reportAggregator (RF-127)', () => {
  it('aggregates versioned rules, severity/status counts, and ensures every check has evidence, limitation, and corrective action', () => {
    const resume = makeSampleResume();
    const extracted: ExtractedPdfText = {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          text: 'Ada Lovelace\nada@example.com\nExperience\nStaff Engineer — Analytical Engine Labs\nBuilt deterministic offline TeX compiler.',
          items: [
            { text: 'Ada Lovelace', x: 54, y: 720, width: 140, height: 16, hasEOL: true },
            { text: 'ada@example.com', x: 54, y: 700, width: 130, height: 11, hasEOL: true },
            { text: 'Experience', x: 54, y: 675, width: 85, height: 12, hasEOL: true },
            {
              text: 'Staff Engineer — Analytical Engine Labs',
              x: 54,
              y: 655,
              width: 240,
              height: 11,
              hasEOL: true,
            },
            {
              text: 'Built deterministic offline TeX compiler.',
              x: 54,
              y: 635,
              width: 260,
              height: 11,
              hasEOL: true,
            },
          ],
        },
      ],
      fullText:
        'Ada Lovelace\nada@example.com\nExperience\nStaff Engineer — Analytical Engine Labs\nBuilt deterministic offline TeX compiler.',
      totalNonWhitespaceChars: 110,
    };

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash: SAMPLE_PDF_HASH,
      sourceMode: 'generated',
      extractionResult: { ok: true, extracted },
    });

    expect(aggregated.report.rulesVersion).toBe(VALIDATION_RULES_VERSION);
    expect(aggregated.report.overallStatus).toBe('pass');
    expect(aggregated.checks).toHaveLength(10);
    expect(aggregated.disclaimer).toBe(ATS_VALIDATION_DISCLAIMER);

    // Every single check must include non-empty evidence, limitation, and correctiveAction
    for (const check of aggregated.checks) {
      expect(check.title.length).toBeGreaterThan(0);
      expect(check.evidence.length).toBeGreaterThan(0);
      expect(check.limitation.length).toBeGreaterThan(0);
      expect(check.correctiveAction.length).toBeGreaterThan(0);
    }

    const totalStatus =
      aggregated.statusCounts.pass +
      aggregated.statusCounts.warn +
      aggregated.statusCounts.fail +
      aggregated.statusCounts.not_assessed;
    expect(totalStatus).toBe(aggregated.checks.length);

    const totalSeverity =
      aggregated.severityCounts.error +
      aggregated.severityCounts.warning +
      aggregated.severityCounts.info;
    expect(totalSeverity).toBe(aggregated.checks.length);
  });

  it('produces a failing report with actionable guidance when PDF text extraction fails (e.g. image-only PDF)', () => {
    const resume = makeSampleResume();
    const aggregated = aggregateValidationReport({
      resume,
      pdfHash: SAMPLE_PDF_HASH,
      sourceMode: 'generated',
      extractionResult: {
        ok: false,
        code: 'NO_EXTRACTABLE_TEXT',
        message: 'PDF contains no extractable text (empty or image-only PDF).',
      },
    });

    expect(aggregated.report.overallStatus).toBe('fail');
    expect(aggregated.severityCounts.error).toBe(1);
    expect(aggregated.statusCounts.fail).toBe(1);
    expect(aggregated.extractedText).toBeNull();
    expect(aggregated.checks[0]?.evidence).toContain('NO_EXTRACTABLE_TEXT');
    expect(aggregated.checks[0]?.limitation.length).toBeGreaterThan(0);
    expect(aggregated.checks[0]?.correctiveAction.length).toBeGreaterThan(0);
  });
});
