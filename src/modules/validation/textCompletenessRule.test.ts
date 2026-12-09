import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import { buildExpectedTextModel, CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';
import { evaluateTextCompleteness, TEXT_COMPLETENESS_RULE_ID } from './textCompletenessRule';
import { normalizeExtractedText, normalizeForTokenMatch } from './textNormalizer';

function makeNormalizedPdf(rawText: string) {
  const text = normalizeExtractedText(rawText);
  const matchText = normalizeForTokenMatch(text);
  return {
    pageCount: 1,
    pages: [{ pageNumber: 1, text, matchText }],
    fullText: text,
    fullMatchText: matchText,
  };
}

function makeSampleResume() {
  const base = createEmptyResumeDocument('Completeness Resume');
  return {
    ...base,
    contact: {
      ...base.contact,
      fullName: 'Grace Hopper',
      email: 'grace@example.com',
    },
    experience: [
      {
        id: createId(),
        role: 'Principal Compiler Architect',
        company: 'COBOL Systems',
        location: 'New York',
        start: { year: 2020, month: 5 },
        current: true,
        bullets: [{ id: createId(), text: 'Designed deterministic offline compilation pipeline.' }],
      },
    ],
  };
}

describe('textCompletenessRule (RF-119)', () => {
  it('passes when all expected contact, section heading, entry, and bullet anchors exist in extracted PDF text', () => {
    const resume = makeSampleResume();
    const expected = buildExpectedTextModel(resume, 'generated');
    const pdf = makeNormalizedPdf(
      'Grace Hopper\ngrace@example.com\nEXPERIENCE\nPrincipal Compiler Architect — COBOL Systems\n' +
        'Designed deterministic o\uFB04ine compilation pipeline.',
    );

    const evaluation = evaluateTextCompleteness(expected, pdf);
    expect(evaluation.ruleResult.ruleId).toBe(TEXT_COMPLETENESS_RULE_ID);
    expect(evaluation.ruleResult.status).toBe('pass');
    expect(evaluation.ruleResult.severity).toBe('info');
    expect(evaluation.missingAnchors).toHaveLength(0);
    expect(evaluation.matchedCount).toBe(evaluation.totalExpected);
  });

  it('detects missing expected tokens with evidence in generated mode and downgrades with caveat in custom mode', () => {
    const resume = makeSampleResume();
    const pdfMissingBulletAndEmail = makeNormalizedPdf(
      'Grace Hopper\nExperience\nPrincipal Compiler Architect\nCOBOL Systems',
    );

    const generatedEval = evaluateTextCompleteness(
      buildExpectedTextModel(resume, 'generated'),
      pdfMissingBulletAndEmail,
    );
    expect(generatedEval.ruleResult.status).toBe('fail');
    expect(generatedEval.ruleResult.severity).toBe('error');
    expect(generatedEval.missingAnchors.map((a) => a.rawText)).toEqual([
      'grace@example.com',
      'Designed deterministic offline compilation pipeline.',
    ]);
    expect(generatedEval.ruleResult.evidence).toContain('grace@example.com');
    expect(generatedEval.ruleResult.evidence).toContain(
      'Designed deterministic offline compilation pipeline.',
    );

    const customEval = evaluateTextCompleteness(
      buildExpectedTextModel(resume, 'custom'),
      pdfMissingBulletAndEmail,
    );
    expect(customEval.ruleResult.status).toBe('warn');
    expect(customEval.ruleResult.severity).toBe('warning');
    expect(customEval.ruleResult.caveat).toBe(CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT);
  });

  it('returns not_assessed without inventing expected content when resume has no visible anchors', () => {
    const emptyResume = createEmptyResumeDocument('Empty Resume');
    const expected = buildExpectedTextModel(emptyResume, 'generated');
    const evaluation = evaluateTextCompleteness(expected, makeNormalizedPdf('Some text'));

    expect(expected.anchors).toHaveLength(0);
    expect(evaluation.ruleResult.status).toBe('not_assessed');
    expect(evaluation.totalExpected).toBe(0);
    expect(evaluation.missingAnchors).toHaveLength(0);
  });
});
