import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import type { ExtractedPdfText } from './pdfTextExtractor';
import { aggregateValidationReport, PDF_TEXT_EXTRACTION_RULE_ID } from './reportAggregator';
import { TEXT_COMPLETENESS_RULE_ID } from './textCompletenessRule';

const HASH = 'b'.repeat(64);

function makeResume(fullName: string) {
  const base = createEmptyResumeDocument('Cause Resume');
  return {
    ...base,
    contact: { ...base.contact, fullName, email: 'ada@example.com' },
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

function makeExtracted(text: string): ExtractedPdfText {
  const items = text.split('\n').map((line, index) => ({
    text: line,
    x: 54,
    y: 720 - index * 20,
    width: 200,
    height: 11,
    hasEOL: true,
  }));
  return {
    pageCount: 1,
    pages: [{ pageNumber: 1, width: 612, height: 792, text, items }],
    fullText: text,
    totalNonWhitespaceChars: text.replace(/\s/g, '').length,
  };
}

function completenessAction(
  fullName: string,
  extractedText: string,
  sourceMode: 'generated' | 'custom',
) {
  const aggregated = aggregateValidationReport({
    resume: makeResume(fullName),
    pdfHash: HASH,
    sourceMode,
    extractionResult: { ok: true, extracted: makeExtracted(extractedText) },
  });
  const check = aggregated.checks.find((c) => c.ruleResult.ruleId === TEXT_COMPLETENESS_RULE_ID);
  if (!check) throw new Error('completeness check missing');
  return check;
}

describe('cause-aware ATS corrective actions (RF-202)', () => {
  it('does not blame user LaTeX when generated-mode text is lost', () => {
    const check = completenessAction(
      'Ada Lovelace',
      'Ada Lovelace\nExperience\nStaff Engineer — Analytical Engine Labs',
      'generated',
    );
    expect(check.ruleResult.status).toBe('fail');
    expect(check.correctiveAction).toMatch(/ResumeForge generated this LaTeX/);
    expect(check.correctiveAction).toMatch(/not caused by hand-written LaTeX/);
    expect(check.correctiveAction).not.toMatch(/custom LaTeX/i);
  });

  it('names the unsupported script as the cause, never the user LaTeX', () => {
    const check = completenessAction(
      'සුනිල් Perera',
      'Perera\nExperience\nStaff Engineer — Analytical Engine Labs',
      'generated',
    );
    expect(check.ruleResult.status).toBe('fail');
    expect(check.correctiveAction).toContain('Sinhala');
    expect(check.correctiveAction).not.toMatch(/pdfLaTeX|ADR-/);
    expect(check.correctiveAction).toMatch(/not an error in your resume/);
  });

  it('still points custom-source users at their own LaTeX', () => {
    const check = completenessAction(
      'Ada Lovelace',
      'Ada Lovelace\nExperience\nStaff Engineer — Analytical Engine Labs',
      'custom',
    );
    expect(check.ruleResult.status).toBe('warn');
    expect(check.correctiveAction).toMatch(/Check your custom LaTeX/);
  });

  it('keeps the generic guidance for passing checks', () => {
    const check = completenessAction(
      'Ada Lovelace',
      'Ada Lovelace\nada@example.com\nExperience\nStaff Engineer — Analytical Engine Labs\nBuilt deterministic offline TeX compiler.',
      'generated',
    );
    expect(check.ruleResult.status).toBe('pass');
    expect(check.correctiveAction).toMatch(/Verify missing contact/);
  });

  it.each([
    ['EMPTY_PDF', /empty file/],
    ['MALFORMED_PDF', /could not be parsed/],
    ['NO_EXTRACTABLE_TEXT', /no selectable text/],
  ] as const)('gives a specific extraction action for %s', (code, pattern) => {
    const aggregated = aggregateValidationReport({
      resume: makeResume('Ada Lovelace'),
      pdfHash: HASH,
      sourceMode: 'generated',
      extractionResult: { ok: false, code, message: 'extraction failed' },
    });
    const check = aggregated.checks.find(
      (c) => c.ruleResult.ruleId === PDF_TEXT_EXTRACTION_RULE_ID,
    );
    expect(check?.correctiveAction).toMatch(pattern);
    expect(check?.correctiveAction).not.toMatch(/rasterized or scanned/);
  });
});
