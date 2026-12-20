import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import {
  DATE_CONSISTENCY_RULE_ID,
  evaluateDateConsistency,
  evaluatePageLengthGuidance,
  PAGE_LENGTH_GUIDANCE_RULE_ID,
} from './dateAndLengthRule';

describe('dateAndLengthRule (RF-126)', () => {
  it('accepts partial year-only and year-month dates while flagging reversed ranges', () => {
    const base = createEmptyResumeDocument('Dates Resume');
    const partialValid = {
      ...base,
      experience: [
        {
          id: createId(),
          role: 'Engineer',
          company: 'Acme',
          start: { year: 2021 },
          end: { year: 2024, month: 6 },
          current: false,
          bullets: [],
        },
      ],
      education: [
        {
          id: createId(),
          institution: 'State University',
          qualification: 'BSc',
          start: { year: 2017 },
          end: { year: 2021 },
        },
      ],
    };

    const validEval = evaluateDateConsistency(partialValid);
    expect(validEval.ruleResult.ruleId).toBe(DATE_CONSISTENCY_RULE_ID);
    expect(validEval.ruleResult.status).toBe('pass');
    expect(validEval.checkedEntries).toBe(2);

    const reversed = {
      ...base,
      experience: [
        {
          id: createId(),
          role: 'Reversed Role',
          company: 'Acme',
          start: { year: 2024, month: 6 },
          end: { year: 2022, month: 1 },
          current: false,
          bullets: [],
        },
      ],
    };

    const reversedEval = evaluateDateConsistency(reversed);
    expect(reversedEval.ruleResult.status).toBe('warn');
    expect(reversedEval.ruleResult.evidence).toContain('end date precedes start date');
  });

  it('enforces no hard one-page requirement and gives advisory-only guidance for longer resumes', () => {
    const onePage = evaluatePageLengthGuidance(1, 'classic');
    expect(onePage.ruleResult.ruleId).toBe(PAGE_LENGTH_GUIDANCE_RULE_ID);
    expect(onePage.ruleResult.status).toBe('pass');

    // 2-page standard resume passes with no hard one-page restriction
    const twoPages = evaluatePageLengthGuidance(2, 'classic');
    expect(twoPages.ruleResult.status).toBe('pass');

    // 3-page academic CV also passes cleanly
    const academicThree = evaluatePageLengthGuidance(3, 'academic');
    expect(academicThree.ruleResult.status).toBe('pass');

    // 3-page classic resume gives advisory warning (never hard fail)
    const threeClassic = evaluatePageLengthGuidance(3, 'classic');
    expect(threeClassic.ruleResult.status).toBe('warn');
    expect(threeClassic.ruleResult.severity).toBe('warning');

    // RF-272: Entry-level template (recommendedMaxPages = 1) warns at 2+ pages, passes at 1 page
    expect(evaluatePageLengthGuidance(1, 'entry').ruleResult.status).toBe('pass');
    const twoEntry = evaluatePageLengthGuidance(2, 'entry');
    expect(twoEntry.ruleResult.status).toBe('warn');
    expect(twoEntry.ruleResult.severity).toBe('warning');
  });
});
