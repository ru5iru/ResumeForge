import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { AtsValidationPanel, FORBIDDEN_ATS_CLAIM_PATTERNS } from '../../components/validation';
import { computeSha256Hex } from '../compiler';
import { createEmptyResumeDocument, createId } from '../core';
import { CONTACT_READABILITY_RULE_ID } from './contactReadabilityRule';
import { CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';
import { FONT_DIAGNOSTIC_RULE_ID } from './fontDiagnosticRule';
import { HEADINGS_RULE_ID } from './headingsRule';
import {
  createImageOnlySamplePdfBytes,
  extractPdfTextByPage,
  type ExtractedPdfText,
} from './pdfTextExtractor';
import { READING_ORDER_RULE_ID } from './readingOrderRule';
import { aggregateValidationReport, PDF_TEXT_EXTRACTION_RULE_ID } from './reportAggregator';
import { TEXT_COMPLETENESS_RULE_ID } from './textCompletenessRule';

function makeRegressionResume() {
  const base = createEmptyResumeDocument('ATS Regression Resume');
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
        start: { year: 2021 },
        current: true,
        bullets: [{ id: createId(), text: 'Built offline deterministic LaTeX pipeline.' }],
      },
    ],
    education: [
      {
        id: createId(),
        institution: 'University of London',
        qualification: 'BSc Mathematics',
        start: { year: 2016 },
        end: { year: 2020 },
      },
    ],
  };
}

function getRule(report: ReturnType<typeof aggregateValidationReport>, ruleId: string) {
  return report.checks.find((c) => c.ruleResult.ruleId === ruleId);
}

describe('Phase 7 ATS validation regression suite (RF-129)', () => {
  it('1. Good PDF: real PDF.js extraction passes completeness, reading order, contact, headings, and renders panel cleanly', async () => {
    const resume = makeRegressionResume();
    const goodText = [
      'Ada Lovelace',
      'ada@example.com',
      'Experience',
      'Staff Engineer - Analytical Engine Labs',
      'Built offline deterministic LaTeX pipeline.',
      'Education',
      'University of London',
      'BSc Mathematics',
    ].join('\n');
    const pdfBytes = createMinimalSamplePdfBytes(goodText);
    const pdfHash = await computeSha256Hex(pdfBytes);

    const extractionResult = await extractPdfTextByPage(pdfBytes);
    expect(extractionResult.ok).toBe(true);

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash,
      sourceMode: 'generated',
      extractionResult,
    });

    expect(
      aggregated.checks
        .filter((c) => c.ruleResult.status === 'fail')
        .map((c) => `${c.ruleResult.ruleId}: ${c.ruleResult.message} (${c.evidence})`),
    ).toEqual([]);
    expect(aggregated.report.overallStatus).toBe('pass');
    expect(getRule(aggregated, PDF_TEXT_EXTRACTION_RULE_ID)?.ruleResult.status).toBe('pass');
    expect(getRule(aggregated, TEXT_COMPLETENESS_RULE_ID)?.ruleResult.status).toBe('pass');
    expect(getRule(aggregated, READING_ORDER_RULE_ID)?.ruleResult.status).toBe('pass');
    expect(getRule(aggregated, CONTACT_READABILITY_RULE_ID)?.ruleResult.status).toBe('pass');
    expect(getRule(aggregated, HEADINGS_RULE_ID)?.ruleResult.status).toBe('pass');
    // Font embedding inspection is unsupported in browser PDF.js -> honestly not_assessed
    expect(getRule(aggregated, FONT_DIAGNOSTIC_RULE_ID)?.ruleResult.status).toBe('not_assessed');

    const html = renderToStaticMarkup(createElement(AtsValidationPanel, { aggregated }));
    expect(html).toContain('Ada Lovelace');
    for (const pattern of FORBIDDEN_ATS_CLAIM_PATTERNS) {
      expect(html).not.toMatch(pattern);
    }
  });

  it('2. Image-only PDF: fails extraction with NO_EXTRACTABLE_TEXT and actionable guidance', async () => {
    const resume = makeRegressionResume();
    const imageOnlyBytes = createImageOnlySamplePdfBytes();
    const pdfHash = await computeSha256Hex(imageOnlyBytes);

    const extractionResult = await extractPdfTextByPage(imageOnlyBytes);
    expect(extractionResult.ok).toBe(false);

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash,
      sourceMode: 'generated',
      extractionResult,
    });

    expect(aggregated.report.overallStatus).toBe('fail');
    expect(getRule(aggregated, PDF_TEXT_EXTRACTION_RULE_ID)?.ruleResult.status).toBe('fail');
    expect(getRule(aggregated, PDF_TEXT_EXTRACTION_RULE_ID)?.evidence).toContain(
      'NO_EXTRACTABLE_TEXT',
    );
  });

  it('3. Missing content PDF: real PDF.js extraction detects missing email and experience bullet', async () => {
    const resume = makeRegressionResume();
    const partialPdfBytes = createMinimalSamplePdfBytes(
      [
        'Ada Lovelace',
        'Experience',
        'Staff Engineer - Analytical Engine Labs',
        'Education',
        'University of London',
        'BSc Mathematics',
      ].join('\n'),
    );
    const pdfHash = await computeSha256Hex(partialPdfBytes);
    const extractionResult = await extractPdfTextByPage(partialPdfBytes);

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash,
      sourceMode: 'generated',
      extractionResult,
    });

    expect(aggregated.report.overallStatus).toBe('fail');
    expect(getRule(aggregated, TEXT_COMPLETENESS_RULE_ID)?.ruleResult.status).toBe('fail');
    expect(getRule(aggregated, TEXT_COMPLETENESS_RULE_ID)?.evidence).toContain('ada@example.com');
    expect(getRule(aggregated, CONTACT_READABILITY_RULE_ID)?.ruleResult.status).toBe('fail');
  });

  it('4. Reordered PDF: detects cross-page section swap in reading order rule', () => {
    const resume = makeRegressionResume();
    const swappedExtracted: ExtractedPdfText = {
      pageCount: 2,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          items: [
            { text: 'Ada Lovelace', x: 54, y: 720, width: 120, height: 14, hasEOL: true },
            { text: 'Education', x: 54, y: 690, width: 80, height: 12, hasEOL: true },
          ],
          text: 'Ada Lovelace\nada@example.com\nEducation\nUniversity of London\nBSc Mathematics',
        },
        {
          pageNumber: 2,
          width: 612,
          height: 792,
          items: [
            { text: 'Experience', x: 54, y: 720, width: 85, height: 12, hasEOL: true },
            { text: 'Staff Engineer', x: 54, y: 700, width: 110, height: 11, hasEOL: true },
          ],
          text: 'Experience\nStaff Engineer — Analytical Engine Labs\nBuilt offline deterministic LaTeX pipeline.',
        },
      ],
      fullText:
        'Ada Lovelace\nada@example.com\nEducation\nUniversity of London\nBSc Mathematics\n\nExperience\nStaff Engineer — Analytical Engine Labs\nBuilt offline deterministic LaTeX pipeline.',
      totalNonWhitespaceChars: 155,
    };

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash: 'c'.repeat(64),
      sourceMode: 'generated',
      extractionResult: { ok: true, extracted: swappedExtracted },
    });

    expect(aggregated.report.overallStatus).toBe('fail');
    expect(getRule(aggregated, READING_ORDER_RULE_ID)?.ruleResult.status).toBe('fail');
    expect(getRule(aggregated, READING_ORDER_RULE_ID)?.evidence).toContain('page 1');
    expect(getRule(aggregated, READING_ORDER_RULE_ID)?.evidence).toContain('page 2');
  });

  it('5. Custom-source mode PDF: surfaces explicit caveat, warns on divergence, and never silently passes headings', async () => {
    const resume = makeRegressionResume();
    const customPdfBytes = createMinimalSamplePdfBytes(
      [
        'Ada Lovelace',
        'Experience',
        'Staff Engineer - Analytical Engine Labs',
        'Education',
        'University of London',
      ].join('\n'),
    );
    const pdfHash = await computeSha256Hex(customPdfBytes);
    const extractionResult = await extractPdfTextByPage(customPdfBytes);

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash,
      sourceMode: 'custom',
      extractionResult,
    });

    expect(aggregated.report.sourceMode).toBe('custom');
    expect(aggregated.report.overallStatus).toBe('warn');
    expect(getRule(aggregated, TEXT_COMPLETENESS_RULE_ID)?.ruleResult.status).toBe('warn');
    expect(getRule(aggregated, TEXT_COMPLETENESS_RULE_ID)?.ruleResult.caveat).toBe(
      CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT,
    );
    expect(getRule(aggregated, HEADINGS_RULE_ID)?.ruleResult.status).not.toBe('pass');
  });
});
