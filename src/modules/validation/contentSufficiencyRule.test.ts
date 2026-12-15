import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId, type Sha256Hex } from '../core';
import { CONTENT_SUFFICIENCY_RULE_ID, evaluateContentSufficiency } from './contentSufficiencyRule';
import type { ExtractedPdfText } from './pdfTextExtractor';
import { aggregateValidationReport } from './reportAggregator';

const HASH = 'a'.repeat(64) as Sha256Hex;

function makeExtracted(text: string): ExtractedPdfText {
  const nonWs = text.replace(/\s+/g, '').length;
  return {
    pageCount: 1,
    pages: [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        items: [
          {
            text,
            x: 72,
            y: 720,
            width: 240,
            height: 11,
            hasEOL: true,
          },
        ],
        text,
      },
    ],
    fullText: text,
    totalNonWhitespaceChars: nonWs,
  };
}

describe('contentSufficiencyRule (RF-234)', () => {
  it('marks a near-empty resume with only a name and email as not_assessed instead of Pass', () => {
    const base = createEmptyResumeDocument('Minimal Resume');
    const resume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
    };
    const extracted = makeExtracted('Ada Lovelace ada@example.com');

    const sufficiency = evaluateContentSufficiency(resume, extracted, 'generated');
    expect(sufficiency.sufficient).toBe(false);
    expect(sufficiency.ruleResult.ruleId).toBe(CONTENT_SUFFICIENCY_RULE_ID);
    expect(sufficiency.ruleResult.status).toBe('not_assessed');
    expect(sufficiency.ruleResult.message).toMatch(/Not enough content to assess/i);

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash: HASH,
      sourceMode: 'generated',
      extractionResult: { ok: true, extracted },
    });
    expect(aggregated.report.overallStatus).toBe('not_assessed');
    expect(aggregated.statusCounts.pass).toBe(0);
    expect(aggregated.statusCounts.not_assessed).toBe(1);
    expect(aggregated.checks).toHaveLength(1);
    expect(aggregated.checks[0]?.ruleResult.ruleId).toBe(CONTENT_SUFFICIENCY_RULE_ID);
  });

  it('allows full ATS checks when the resume has populated sections and sufficient text', () => {
    const base = createEmptyResumeDocument('Full Resume');
    const resume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
      experience: [
        {
          id: createId(),
          company: 'Analytical Engine Co',
          role: 'Lead Mathematician',
          current: true,
          bullets: [
            {
              id: createId(),
              text: 'Designed deterministic algorithms for symbolic computation.',
            },
          ],
        },
      ],
    };
    const extracted = makeExtracted(
      'Ada Lovelace ada@example.com Experience Lead Mathematician Analytical Engine Co Designed deterministic algorithms for symbolic computation.',
    );

    const sufficiency = evaluateContentSufficiency(resume, extracted, 'generated');
    expect(sufficiency.sufficient).toBe(true);

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash: HASH,
      sourceMode: 'generated',
      extractionResult: { ok: true, extracted },
    });
    expect(aggregated.report.overallStatus).not.toBe('not_assessed');
    expect(aggregated.statusCounts.pass).toBeGreaterThan(0);
  });
});
