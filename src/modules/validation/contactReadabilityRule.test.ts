import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../core';
import { CONTACT_READABILITY_RULE_ID, evaluateContactReadability } from './contactReadabilityRule';
import { CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';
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

describe('contactReadabilityRule (RF-121)', () => {
  it('passes when supplied email and phone are readable (including normalized phone formatting)', () => {
    const base = createEmptyResumeDocument('Contact Pass');
    const resume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
        phone: '+1 (555) 010-2000',
      },
    };

    const evaluation = evaluateContactReadability(
      resume,
      makePdf('Ada Lovelace | ada@example.com | +1 555-010-2000'),
    );
    expect(evaluation.ruleResult.ruleId).toBe(CONTACT_READABILITY_RULE_ID);
    expect(evaluation.ruleResult.status).toBe('pass');
    expect(evaluation.checkedFields).toEqual(['email', 'phone']);
    expect(evaluation.missingFields).toEqual([]);
  });

  it('flags missing supplied email/phone while never failing on absent optional contact fields', () => {
    const base = createEmptyResumeDocument('Contact Partial');
    // Email supplied, optional phone omitted
    const emailOnlyResume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
    };

    const passEmailOnly = evaluateContactReadability(
      emailOnlyResume,
      makePdf('Ada Lovelace | ada@example.com'),
    );
    expect(passEmailOnly.ruleResult.status).toBe('pass');
    expect(passEmailOnly.checkedFields).toEqual(['email']);

    const missingEmail = evaluateContactReadability(
      emailOnlyResume,
      makePdf('Ada Lovelace | London'),
      'generated',
    );
    expect(missingEmail.ruleResult.status).toBe('fail');
    expect(missingEmail.ruleResult.severity).toBe('error');
    expect(missingEmail.missingFields).toEqual(['email']);

    const missingEmailCustom = evaluateContactReadability(
      emailOnlyResume,
      makePdf('Ada Lovelace | London'),
      'custom',
    );
    expect(missingEmailCustom.ruleResult.status).toBe('warn');
    expect(missingEmailCustom.ruleResult.caveat).toBe(CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT);

    // Neither email nor phone supplied -> not_assessed (never a failure)
    const noOptionalContacts = evaluateContactReadability(base, makePdf('Ada Lovelace'));
    expect(noOptionalContacts.ruleResult.status).toBe('not_assessed');
    expect(noOptionalContacts.checkedFields).toEqual([]);
    expect(noOptionalContacts.missingFields).toEqual([]);
  });
});
