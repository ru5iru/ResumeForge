import {
  isReversedDateRange,
  validationRuleResultSchema,
  type ResumeDocument,
  type TemplateId,
  type ValidationRuleResult,
} from '../core';
import { defaultTemplateRegistry, type TemplateRegistry } from '../templates';

export const DATE_CONSISTENCY_RULE_ID = 'ats.date-consistency';
export const PAGE_LENGTH_GUIDANCE_RULE_ID = 'ats.page-length';

export interface DateConsistencyEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly checkedEntries: number;
  readonly issueDescriptions: readonly string[];
}

export interface PageLengthEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly pageCount: number;
}

/**
 * Checks date range consistency across experience and education entries.
 * Partial dates (year-only or year+month) are fully accepted; flags reversed
 * date ranges or contradictory current+end states as warnings.
 */
export function evaluateDateConsistency(resume: ResumeDocument): DateConsistencyEvaluation {
  let checkedEntries = 0;
  const issueDescriptions: string[] = [];

  resume.experience.forEach((entry, idx) => {
    if (!entry.start && !entry.end && !entry.current) {
      return;
    }
    checkedEntries += 1;
    const label = entry.role || entry.company || `Experience ${idx + 1}`;
    if (entry.start && entry.end && isReversedDateRange(entry.start, entry.end)) {
      issueDescriptions.push(`${label}: end date precedes start date`);
    }
    if (entry.current && entry.end) {
      issueDescriptions.push(`${label}: marked current while also specifying an end date`);
    }
  });

  resume.education.forEach((entry, idx) => {
    if (!entry.start && !entry.end) {
      return;
    }
    checkedEntries += 1;
    const label = entry.institution || entry.qualification || `Education ${idx + 1}`;
    if (entry.start && entry.end && isReversedDateRange(entry.start, entry.end)) {
      issueDescriptions.push(`${label}: end date precedes start date`);
    }
  });

  if (checkedEntries === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: DATE_CONSISTENCY_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'No dated experience or education entries to check for date consistency.',
    });
    return { ruleResult, checkedEntries, issueDescriptions };
  }

  if (issueDescriptions.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: DATE_CONSISTENCY_RULE_ID,
      status: 'pass',
      severity: 'info',
      message: `All ${checkedEntries} dated entry range(s) are consistent (partial year-only and year-month dates accepted).`,
    });
    return { ruleResult, checkedEntries, issueDescriptions };
  }

  const ruleResult = validationRuleResultSchema.parse({
    ruleId: DATE_CONSISTENCY_RULE_ID,
    status: 'warn',
    severity: 'warning',
    message: `Found ${issueDescriptions.length} date consistency warning(s) across resume entries.`,
    evidence: issueDescriptions.slice(0, 5).join('; '),
  });
  return { ruleResult, checkedEntries, issueDescriptions };
}

/**
 * Provides advisory page-count guidance with NO hard one-page requirement.
 * 1-2 pages (and up to 4 pages for academic CVs) pass cleanly; longer documents
 * receive advisory guidance only (never a hard failure).
 */
export function evaluatePageLengthGuidance(
  pageCount: number,
  templateId: TemplateId = 'classic',
  registry: TemplateRegistry = defaultTemplateRegistry,
): PageLengthEvaluation {
  if (!Number.isInteger(pageCount) || pageCount <= 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: PAGE_LENGTH_GUIDANCE_RULE_ID,
      status: 'fail',
      severity: 'error',
      message: 'Compiled PDF reports zero pages.',
    });
    return { ruleResult, pageCount };
  }

  const found = registry.get(templateId);
  const recommendedMaxPages = found.ok ? found.template.metadata.recommendedMaxPages : 2;
  const advisoryThreshold = recommendedMaxPages + 1;

  if (pageCount < advisoryThreshold) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: PAGE_LENGTH_GUIDANCE_RULE_ID,
      status: 'pass',
      severity: 'info',
      message:
        pageCount === 1
          ? 'Resume length is 1 page.'
          : `Resume length is ${pageCount} pages (multi-page resumes are supported with no hard one-page requirement).`,
      evidence: `Page count: ${pageCount} (${templateId} template)`,
    });
    return { ruleResult, pageCount };
  }

  const ruleResult = validationRuleResultSchema.parse({
    ruleId: PAGE_LENGTH_GUIDANCE_RULE_ID,
    status: 'warn',
    severity: 'warning',
    message: `Resume spans ${pageCount} pages; multi-page resumes are valid, but consider reviewing concise phrasing if targeting roles that prefer 1–2 pages.`,
    evidence: `Page count: ${pageCount} (${templateId} template, advisory threshold ${advisoryThreshold}+)`,
  });
  return { ruleResult, pageCount };
}
