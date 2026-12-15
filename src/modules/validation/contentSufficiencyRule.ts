import {
  validationRuleResultSchema,
  type ResumeDocument,
  type SourceMode,
  type ValidationRuleResult,
} from '../core';
import type { ExtractedPdfText } from './pdfTextExtractor';

export const CONTENT_SUFFICIENCY_RULE_ID = 'ats.content-sufficiency';
export const MIN_EXTRACTED_NON_WHITESPACE_CHARS = 60;

export interface ContentSufficiencyEvaluation {
  readonly sufficient: boolean;
  readonly populatedBodySectionCount: number;
  readonly extractedCharCount: number;
  readonly missingItems: readonly string[];
  readonly ruleResult: ValidationRuleResult;
}

function countPopulatedBodySections(resume: ResumeDocument): number {
  let count = 0;
  if (resume.summary && resume.summary.trim().length > 0) count += 1;
  if (resume.experience.length > 0) count += 1;
  if (resume.education.length > 0) count += 1;
  if (resume.skills.some((category) => category.items.length > 0)) count += 1;
  if (resume.projects.length > 0) count += 1;
  if (resume.certifications.length > 0) count += 1;
  if (resume.achievements.length > 0) count += 1;
  if (resume.languages.length > 0) count += 1;
  if (resume.publications.length > 0) count += 1;
  if (resume.customSections.some((section) => section.entries.length > 0)) count += 1;
  return count;
}

/**
 * Ensures near-empty resumes (e.g., only a name and email, or fewer than 60
 * extracted non-whitespace characters) report `Not enough content to assess`
 * instead of falsely reporting `Pass` across technical ATS readability checks (RF-234).
 */
export function evaluateContentSufficiency(
  resume: ResumeDocument,
  extracted: ExtractedPdfText,
  sourceMode: SourceMode,
): ContentSufficiencyEvaluation {
  const populatedBodySectionCount = countPopulatedBodySections(resume);
  const extractedCharCount = extracted.totalNonWhitespaceChars;
  const missingItems: string[] = [];

  if (populatedBodySectionCount === 0) {
    if (sourceMode === 'generated') {
      missingItems.push(
        'at least one resume section (such as Experience, Education, Summary, Skills, or Projects)',
      );
      if (extractedCharCount < MIN_EXTRACTED_NON_WHITESPACE_CHARS) {
        missingItems.push(
          `more readable resume text (found ${extractedCharCount} characters; at least ${MIN_EXTRACTED_NON_WHITESPACE_CHARS} recommended)`,
        );
      }
    } else if (extractedCharCount < MIN_EXTRACTED_NON_WHITESPACE_CHARS) {
      missingItems.push(
        `more readable text in your custom LaTeX (found ${extractedCharCount} characters; at least ${MIN_EXTRACTED_NON_WHITESPACE_CHARS} needed to assess readability)`,
      );
    }
  }

  const sufficient = missingItems.length === 0;
  const ruleResult = validationRuleResultSchema.parse({
    ruleId: CONTENT_SUFFICIENCY_RULE_ID,
    status: sufficient ? 'pass' : 'not_assessed',
    severity: sufficient ? 'info' : 'warning',
    message: sufficient
      ? `Resume contains enough content to assess technical readability (${populatedBodySectionCount} populated section(s), ${extractedCharCount} extracted characters).`
      : `Not enough content to assess ATS readability yet. Missing: ${missingItems.join('; ')}.`,
    evidence: `Populated body sections: ${populatedBodySectionCount}; extracted non-whitespace chars: ${extractedCharCount} (minimum ${MIN_EXTRACTED_NON_WHITESPACE_CHARS})`,
  });

  return {
    sufficient,
    populatedBodySectionCount,
    extractedCharCount,
    missingItems,
    ruleResult,
  };
}
