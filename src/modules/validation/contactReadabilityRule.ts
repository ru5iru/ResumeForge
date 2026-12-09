import {
  validationRuleResultSchema,
  type ResumeDocument,
  type SourceMode,
  type ValidationRuleResult,
} from '../core';
import { CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';
import { normalizeForTokenMatch, type NormalizedExtractedPdf } from './textNormalizer';

export const CONTACT_READABILITY_RULE_ID = 'ats.contact-readability';

export type SuppliedContactField = 'email' | 'phone';

export interface ContactReadabilityEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly checkedFields: readonly SuppliedContactField[];
  readonly missingFields: readonly SuppliedContactField[];
}

function digitsOnly(value: string): string {
  return value.replace(/\D+/g, '');
}

function isPhoneReadable(suppliedPhone: string, normalizedPdf: NormalizedExtractedPdf): boolean {
  const normalizedPhone = normalizeForTokenMatch(suppliedPhone);
  if (normalizedPhone.length > 0 && normalizedPdf.fullMatchText.includes(normalizedPhone)) {
    return true;
  }
  const phoneDigits = digitsOnly(suppliedPhone);
  if (phoneDigits.length >= 7) {
    return digitsOnly(normalizedPdf.fullText).includes(phoneDigits);
  }
  return false;
}

function isEmailReadable(suppliedEmail: string, normalizedPdf: NormalizedExtractedPdf): boolean {
  const normalizedEmail = normalizeForTokenMatch(suppliedEmail);
  return normalizedEmail.length > 0 && normalizedPdf.fullMatchText.includes(normalizedEmail);
}

/**
 * Verifies that supplied contact fields (email and/or phone) are extractable
 * from the compiled PDF text. Absent optional contact fields are never treated
 * as failures.
 */
export function evaluateContactReadability(
  resume: ResumeDocument,
  normalizedPdf: NormalizedExtractedPdf,
  sourceMode: SourceMode = 'generated',
): ContactReadabilityEvaluation {
  const email = resume.contact.email?.trim() ?? '';
  const phone = resume.contact.phone?.trim() ?? '';
  const caveat = sourceMode === 'custom' ? CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT : undefined;

  const checkedFields: SuppliedContactField[] = [];
  const missingFields: SuppliedContactField[] = [];

  if (email.length > 0) {
    checkedFields.push('email');
    if (!isEmailReadable(email, normalizedPdf)) {
      missingFields.push('email');
    }
  }

  if (phone.length > 0) {
    checkedFields.push('phone');
    if (!isPhoneReadable(phone, normalizedPdf)) {
      missingFields.push('phone');
    }
  }

  if (checkedFields.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: CONTACT_READABILITY_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'No optional email or phone was supplied; contact readability check not assessed.',
      ...(caveat ? { caveat } : {}),
    });
    return {
      ruleResult,
      checkedFields,
      missingFields,
    };
  }

  if (missingFields.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: CONTACT_READABILITY_RULE_ID,
      status: 'pass',
      severity: 'info',
      message: `All supplied contact fields (${checkedFields.join(', ')}) are readable in extracted PDF text.`,
      ...(caveat ? { caveat } : {}),
    });
    return {
      ruleResult,
      checkedFields,
      missingFields,
    };
  }

  const isCustom = sourceMode === 'custom';
  const ruleResult = validationRuleResultSchema.parse({
    ruleId: CONTACT_READABILITY_RULE_ID,
    status: isCustom ? 'warn' : 'fail',
    severity: isCustom ? 'warning' : 'error',
    message: `Supplied contact field(s) could not be read from extracted PDF text: ${missingFields.join(', ')}.`,
    evidence: `Missing supplied contact field(s): ${missingFields.join(', ')}`,
    ...(caveat ? { caveat } : {}),
  });

  return {
    ruleResult,
    checkedFields,
    missingFields,
  };
}
