import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId, toCustomSectionKey } from '../core';
import { buildExpectedTextModel, CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';
import { evaluateSectionHeadings, HEADINGS_RULE_ID } from './headingsRule';
import { normalizeExtractedText, normalizeForTokenMatch } from './textNormalizer';

function makePdf(rawText: string) {
  const text = normalizeExtractedText(rawText);
  const matchText = normalizeForTokenMatch(text);
  return {
    pageCount: 1,
    pages: [{ pageNumber: 1, text, matchText }],
    fullText: text,
    fullMatchText: matchText,
  };
}

describe('headingsRule (RF-122)', () => {
  it('passes on recognizable standard headings and warns on unusual custom section headings', () => {
    const base = createEmptyResumeDocument('Headings Resume');
    const standardResume = {
      ...base,
      experience: [
        {
          id: createId(),
          role: 'Engineer',
          company: 'Acme',
          current: true,
          bullets: [{ id: createId(), text: 'Shipped features.' }],
        },
      ],
    };

    const passEval = evaluateSectionHeadings(
      buildExpectedTextModel(standardResume, 'generated'),
      makePdf('EXPERIENCE\nEngineer — Acme\nShipped features.'),
    );
    expect(passEval.ruleResult.ruleId).toBe(HEADINGS_RULE_ID);
    expect(passEval.ruleResult.status).toBe('pass');
    expect(passEval.unusualHeadings).toHaveLength(0);

    const customSectionId = createId();
    const unusualResume = {
      ...standardResume,
      customSections: [
        {
          id: customSectionId,
          heading: 'My Superpower Quests',
          entries: [{ id: createId(), text: 'Solved hard bugs.' }],
        },
      ],
      sectionOrder: [...standardResume.sectionOrder, toCustomSectionKey(customSectionId)],
    };

    const warnEval = evaluateSectionHeadings(
      buildExpectedTextModel(unusualResume, 'generated'),
      makePdf('EXPERIENCE\nEngineer — Acme\nMy Superpower Quests\nSolved hard bugs.'),
    );
    expect(warnEval.ruleResult.status).toBe('warn');
    expect(warnEval.ruleResult.severity).toBe('warning');
    expect(warnEval.unusualHeadings.map((h) => h.rawText)).toEqual(['My Superpower Quests']);
    expect(warnEval.ruleResult.evidence).toContain('My Superpower Quests');
  });

  it('never silently assumes custom LaTeX mode headings are ATS-compliant', () => {
    const base = createEmptyResumeDocument('Custom Headings Resume');
    const resume = {
      ...base,
      experience: [
        {
          id: createId(),
          role: 'Engineer',
          company: 'Acme',
          current: true,
          bullets: [{ id: createId(), text: 'Built things.' }],
        },
      ],
    };

    const customEval = evaluateSectionHeadings(
      buildExpectedTextModel(resume, 'custom'),
      makePdf('Experience\nEngineer\nBuilt things.'),
    );
    expect(customEval.ruleResult.status).not.toBe('pass');
    expect(customEval.ruleResult.status).toBe('not_assessed');
    expect(customEval.ruleResult.caveat).toBe(CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT);
  });
});
