import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import { buildExpectedTextModel, CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';
import { evaluateReadingOrder, READING_ORDER_RULE_ID } from './readingOrderRule';
import { normalizeExtractedText, normalizeForTokenMatch } from './textNormalizer';

function makeMultiPagePdf(pageTexts: readonly string[]) {
  const pages = pageTexts.map((raw, idx) => {
    const text = normalizeExtractedText(raw);
    return {
      pageNumber: idx + 1,
      text,
      matchText: normalizeForTokenMatch(text),
    };
  });
  const fullText = pages.map((p) => p.text).join('\n\n');
  return {
    pageCount: pages.length,
    pages,
    fullText,
    fullMatchText: normalizeForTokenMatch(fullText),
  };
}

function makeOrderedResume() {
  const base = createEmptyResumeDocument('Reading Order Resume');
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
        role: 'Lead Engineer',
        company: 'Engine Corp',
        current: true,
        bullets: [{ id: createId(), text: 'Built deterministic parser.' }],
      },
    ],
    education: [
      {
        id: createId(),
        institution: 'University of London',
        qualification: 'BSc Mathematics',
      },
    ],
  };
}

describe('readingOrderRule (RF-120)', () => {
  it('passes when anchors appear in monotonic reading order across multiple pages', () => {
    const resume = makeOrderedResume();
    const expected = buildExpectedTextModel(resume, 'generated');
    const pdf = makeMultiPagePdf([
      'Ada Lovelace\nada@example.com\nExperience\nLead Engineer — Engine Corp\nBuilt deterministic parser.',
      'Education\nUniversity of London\nBSc Mathematics',
    ]);

    const evaluation = evaluateReadingOrder(expected, pdf);
    expect(evaluation.ruleResult.ruleId).toBe(READING_ORDER_RULE_ID);
    expect(evaluation.ruleResult.status).toBe('pass');
    expect(evaluation.inversions).toHaveLength(0);
    expect(evaluation.checkedAnchorCount).toBeGreaterThanOrEqual(6);
  });

  it('fails in generated mode and warns with caveat in custom mode on a deliberately swapped fixture', () => {
    const resume = makeOrderedResume();
    // Deliberately swap Education onto page 1 ahead of Experience on page 2
    const swappedPdf = makeMultiPagePdf([
      'Ada Lovelace\nada@example.com\nEducation\nUniversity of London\nBSc Mathematics',
      'Experience\nLead Engineer — Engine Corp\nBuilt deterministic parser.',
    ]);

    const generatedEval = evaluateReadingOrder(
      buildExpectedTextModel(resume, 'generated'),
      swappedPdf,
    );
    expect(generatedEval.ruleResult.status).toBe('fail');
    expect(generatedEval.ruleResult.severity).toBe('error');
    expect(generatedEval.inversions.length).toBeGreaterThan(0);
    expect(generatedEval.ruleResult.evidence).toContain('page 1');
    expect(generatedEval.ruleResult.evidence).toContain('page 2');

    const customEval = evaluateReadingOrder(buildExpectedTextModel(resume, 'custom'), swappedPdf);
    expect(customEval.ruleResult.status).toBe('warn');
    expect(customEval.ruleResult.severity).toBe('warning');
    expect(customEval.ruleResult.caveat).toBe(CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT);
  });
});
