import {
  nowUtcTimestamp,
  validationReportSchema,
  validationRuleResultSchema,
  type ResumeDocument,
  type Sha256Hex,
  type SourceMode,
  type ValidationReport,
  type ValidationRuleResult,
  type ValidationStatus,
} from '../core';
import { CONTACT_READABILITY_RULE_ID, evaluateContactReadability } from './contactReadabilityRule';
import { CONTENT_SUFFICIENCY_RULE_ID, evaluateContentSufficiency } from './contentSufficiencyRule';
import {
  DATE_CONSISTENCY_RULE_ID,
  evaluateDateConsistency,
  evaluatePageLengthGuidance,
  PAGE_LENGTH_GUIDANCE_RULE_ID,
} from './dateAndLengthRule';
import { DUPLICATE_TEXT_RULE_ID, evaluateDuplicateText } from './duplicateTextRule';
import { detectUnsupportedLatexScripts } from '../templates';
import { buildExpectedTextModel } from './expectedTextModel';
import { evaluateFontDiagnostic, FONT_DIAGNOSTIC_RULE_ID } from './fontDiagnosticRule';
import { evaluateSectionHeadings, HEADINGS_RULE_ID } from './headingsRule';
import { evaluateLayoutHeuristic, LAYOUT_HEURISTIC_RULE_ID } from './layoutHeuristicRule';
import type { ExtractedPdfText, PdfTextExtractionResult } from './pdfTextExtractor';
import { evaluateReadingOrder, READING_ORDER_RULE_ID } from './readingOrderRule';
import { evaluateTextCompleteness, TEXT_COMPLETENESS_RULE_ID } from './textCompletenessRule';
import { normalizeExtractedPdfPages, type NormalizedExtractedPdf } from './textNormalizer';

export const VALIDATION_RULES_VERSION = '1.0.0';
export const PDF_TEXT_EXTRACTION_RULE_ID = 'ats.pdf-text-extraction';

export const ATS_VALIDATION_DISCLAIMER =
  'Technical PDF readability checks only — these checks inspect local text extraction, ordering, and geometry and do not guarantee passing any specific employer ATS or predict hiring rank.';

export interface EnrichedValidationCheck {
  readonly ruleResult: ValidationRuleResult;
  readonly title: string;
  readonly evidence: string;
  readonly limitation: string;
  readonly correctiveAction: string;
}

export interface SeverityCounts {
  readonly error: number;
  readonly warning: number;
  readonly info: number;
}

export interface StatusCounts {
  readonly pass: number;
  readonly warn: number;
  readonly fail: number;
  readonly not_assessed: number;
}

export interface AggregatedValidationReport {
  readonly report: ValidationReport;
  readonly checks: readonly EnrichedValidationCheck[];
  readonly severityCounts: SeverityCounts;
  readonly statusCounts: StatusCounts;
  readonly extractedText: NormalizedExtractedPdf | null;
  readonly disclaimer: string;
}

export interface AggregateValidationInput {
  readonly resume: ResumeDocument;
  readonly pdfHash: Sha256Hex;
  readonly sourceMode: SourceMode;
  readonly extractionResult: PdfTextExtractionResult;
  readonly fontEmbeddingInspectionSupported?: boolean;
  readonly detectedFontNames?: readonly string[];
}

interface RuleGuidanceMetadata {
  readonly title: string;
  readonly limitation: string;
  readonly correctiveAction: string;
}

const RULE_GUIDANCE: Readonly<Record<string, RuleGuidanceMetadata>> = {
  [CONTENT_SUFFICIENCY_RULE_ID]: {
    title: 'Content sufficiency',
    limitation:
      'Minimum content thresholds prevent misleading Pass results on sparse or empty drafts; they do not evaluate writing quality or job fit.',
    correctiveAction:
      'Add at least one populated section (Experience, Education, Summary, Skills, or Projects) and recompile to run full ATS readability checks.',
  },
  [PDF_TEXT_EXTRACTION_RULE_ID]: {
    title: 'PDF text extraction',
    limitation:
      'Uses browser PDF.js text extraction; employer ATS parsers may use different PDF engines.',
    correctiveAction:
      'Recompile the PDF; if text still cannot be extracted, check the compile diagnostics for TeX errors.',
  },
  [TEXT_COMPLETENESS_RULE_ID]: {
    title: 'Text completeness',
    limitation:
      'Matches normalized substrings against structured resume fields; custom LaTeX wording may intentionally differ.',
    correctiveAction:
      'Verify missing contact, heading, or bullet fields are visible and properly escaped in LaTeX.',
  },
  [READING_ORDER_RULE_ID]: {
    title: 'Reading order',
    limitation:
      'Checks monotonic anchor sequence in extracted text; visual layout may still differ from text stream order.',
    correctiveAction:
      'Use a single-column template and avoid floating text boxes or multi-column macros.',
  },
  [CONTACT_READABILITY_RULE_ID]: {
    title: 'Contact readability',
    limitation:
      'Checks only supplied email and phone fields; links and physical addresses are not verified for external reachability.',
    correctiveAction:
      'Place email and phone in plain body text at the top of page 1 rather than headers/footers or images.',
  },
  [HEADINGS_RULE_ID]: {
    title: 'Section headings',
    limitation:
      'Matches against common English ATS headings; non-English or domain-specific headings may be flagged as unusual.',
    correctiveAction:
      'Use standard section headings (e.g. Experience, Education, Skills, Projects) when targeting automated parsers.',
  },
  [DUPLICATE_TEXT_RULE_ID]: {
    title: 'Unexpected duplicate text',
    limitation:
      'Heuristic multiplicity comparison for anchors >= 15 characters; short repeated phrases are not analyzed.',
    correctiveAction:
      'Check LaTeX styling for fake-bold overlays, repeated headers, or duplicated custom macros.',
  },
  [LAYOUT_HEURISTIC_RULE_ID]: {
    title: 'Layout geometry & density',
    limitation:
      'Heuristic based on PDF.js item bounding boxes; custom drawing primitives or missing geometry cannot be assessed.',
    correctiveAction:
      'Prefer a clean single-column layout, increase margins or spacing, and resolve overlapping text boxes.',
  },
  [FONT_DIAGNOSTIC_RULE_ID]: {
    title: 'Font & Unicode mapping',
    limitation:
      'Browser PDF.js verifies Unicode glyph extraction but cannot inspect binary font embedding tables.',
    correctiveAction:
      'Use standard Unicode-mapped LaTeX fonts (e.g. Latin Modern) and avoid custom icon fonts for text.',
  },
  [DATE_CONSISTENCY_RULE_ID]: {
    title: 'Date consistency',
    limitation:
      'Checks structured start/end date ordering only; does not validate employment gaps or custom-source dates.',
    correctiveAction:
      'Ensure end dates do not precede start dates and remove end dates on currently active roles.',
  },
  [PAGE_LENGTH_GUIDANCE_RULE_ID]: {
    title: 'Page count guidance',
    limitation:
      'Advisory guidance only; appropriate resume length depends on seniority, region, and industry.',
    correctiveAction:
      'Review page count against your target role norms; concise 1–2 page resumes are common for industry roles.',
  },
};

interface CauseContext {
  readonly sourceMode: SourceMode;
  readonly unsupportedScripts: readonly string[];
  readonly extractionErrorCode?: string;
}

const EXTRACTION_FAILURE_ACTIONS: Readonly<Record<string, string>> = {
  EMPTY_PDF:
    'The compiler returned an empty file. Recompile the PDF; if it stays empty, check the compile diagnostics for a TeX error.',
  MALFORMED_PDF:
    'The PDF could not be parsed. Recompile the PDF; the file may have been truncated by an interrupted compile.',
  INSPECTOR_LOAD_FAILED:
    'The PDF text inspector did not download, so the PDF was not checked. Check your connection and run the check again; the PDF itself was not found faulty.',
  NO_EXTRACTABLE_TEXT:
    'The PDF has pages but no selectable text. Check that the resume has visible content and that custom LaTeX does not convert text to images or outlines.',
};

/**
 * Names the actual cause of a failure instead of blaming the user's LaTeX by
 * default. Generated source is produced by ResumeForge, so it is never described
 * as hand-written LaTeX; unsupported scripts are named explicitly (ADR-0002).
 */
function resolveCorrectiveAction(
  ruleResult: ValidationRuleResult,
  fallback: string,
  ctx: CauseContext,
): string {
  if (ruleResult.ruleId === PDF_TEXT_EXTRACTION_RULE_ID && ruleResult.status === 'fail') {
    return (
      (ctx.extractionErrorCode ? EXTRACTION_FAILURE_ACTIONS[ctx.extractionErrorCode] : undefined) ??
      fallback
    );
  }

  const isProblem = ruleResult.status === 'fail' || ruleResult.status === 'warn';
  if (!isProblem) {
    return fallback;
  }

  if (ruleResult.ruleId === TEXT_COMPLETENESS_RULE_ID) {
    if (ctx.unsupportedScripts.length > 0) {
      return `Text written in ${ctx.unsupportedScripts.join(', ')} cannot be shown in the PDF, so those characters are missing from it. This is not an error in your resume: replace them with Latin text, or export .tex and compile it with XeLaTeX or LuaLaTeX.`;
    }
    if (ctx.sourceMode === 'generated') {
      return 'ResumeForge generated this LaTeX, so the missing text is not caused by hand-written LaTeX. Recompile the PDF; if it persists, try another template or font in Formatting settings.';
    }
    return 'Check your custom LaTeX: make sure each missing contact, heading, or bullet field is present, visible and properly escaped.';
  }

  if (ruleResult.ruleId === DUPLICATE_TEXT_RULE_ID && ctx.sourceMode === 'generated') {
    return 'ResumeForge generated this LaTeX, so duplicated text is not caused by hand-written macros. Recompile the PDF, or try another template if the repeats persist.';
  }

  return fallback;
}

function enrichCheck(ruleResult: ValidationRuleResult, ctx: CauseContext): EnrichedValidationCheck {
  const meta = RULE_GUIDANCE[ruleResult.ruleId] ?? {
    title: ruleResult.ruleId,
    limitation: 'Automated local heuristic check with limited scope.',
    correctiveAction: 'Inspect the extracted text preview and adjust resume formatting as needed.',
  };

  const evidence = ruleResult.evidence?.trim() || ruleResult.message;
  const limitation = ruleResult.caveat
    ? `${meta.limitation} ${ruleResult.caveat}`
    : meta.limitation;

  return {
    ruleResult,
    title: meta.title,
    evidence,
    limitation,
    correctiveAction: resolveCorrectiveAction(ruleResult, meta.correctiveAction, ctx),
  };
}

function computeOverallStatus(rules: readonly ValidationRuleResult[]): ValidationStatus {
  if (rules.some((r) => r.status === 'fail')) {
    return 'fail';
  }
  if (rules.some((r) => r.status === 'warn')) {
    return 'warn';
  }
  if (rules.some((r) => r.status === 'pass')) {
    return 'pass';
  }
  return 'not_assessed';
}

function buildCounts(rules: readonly ValidationRuleResult[]): {
  readonly severityCounts: SeverityCounts;
  readonly statusCounts: StatusCounts;
} {
  let error = 0;
  let warning = 0;
  let info = 0;
  let pass = 0;
  let warn = 0;
  let fail = 0;
  let not_assessed = 0;

  for (const r of rules) {
    if (r.severity === 'error') error += 1;
    else if (r.severity === 'warning') warning += 1;
    else info += 1;

    if (r.status === 'pass') pass += 1;
    else if (r.status === 'warn') warn += 1;
    else if (r.status === 'fail') fail += 1;
    else not_assessed += 1;
  }

  return {
    severityCounts: { error, warning, info },
    statusCounts: { pass, warn, fail, not_assessed },
  };
}

function runRulesOnExtractedPdf(
  resume: ResumeDocument,
  sourceMode: SourceMode,
  extracted: ExtractedPdfText,
  normalizedPdf: NormalizedExtractedPdf,
  fontEmbeddingInspectionSupported?: boolean,
  detectedFontNames?: readonly string[],
): ValidationRuleResult[] {
  const expected = buildExpectedTextModel(resume, sourceMode);

  const extractionPass = validationRuleResultSchema.parse({
    ruleId: PDF_TEXT_EXTRACTION_RULE_ID,
    status: 'pass',
    severity: 'info',
    message: `Extracted ${extracted.totalNonWhitespaceChars} non-whitespace character(s) across ${extracted.pageCount} page(s).`,
    evidence: `Pages: ${extracted.pageCount}; extracted chars: ${extracted.totalNonWhitespaceChars}`,
  });

  const completeness = evaluateTextCompleteness(expected, normalizedPdf).ruleResult;
  const readingOrder = evaluateReadingOrder(expected, normalizedPdf).ruleResult;
  const contactReadability = evaluateContactReadability(
    resume,
    normalizedPdf,
    sourceMode,
  ).ruleResult;
  const headings = evaluateSectionHeadings(expected, normalizedPdf).ruleResult;
  const duplicateText = evaluateDuplicateText(expected, normalizedPdf).ruleResult;
  const layout = evaluateLayoutHeuristic(extracted).ruleResult;
  const fontDiag = evaluateFontDiagnostic({
    extracted,
    ...(fontEmbeddingInspectionSupported !== undefined ? { fontEmbeddingInspectionSupported } : {}),
    ...(detectedFontNames !== undefined ? { detectedFontNames } : {}),
  }).ruleResult;
  const dateConsistency = evaluateDateConsistency(resume).ruleResult;
  const pageLength = evaluatePageLengthGuidance(
    extracted.pageCount,
    resume.layout.templateId,
  ).ruleResult;

  return [
    extractionPass,
    completeness,
    readingOrder,
    contactReadability,
    headings,
    duplicateText,
    layout,
    fontDiag,
    dateConsistency,
    pageLength,
  ];
}

/**
 * Runs all versioned Phase 7 ATS technical validation rules, aggregates
 * severity/status counts, validates the report against `validationReportSchema`,
 * and guarantees every check carries explicit evidence, limitation, and
 * corrective action.
 */
export function aggregateValidationReport(
  input: AggregateValidationInput,
): AggregatedValidationReport {
  let rules: ValidationRuleResult[];
  let normalizedPdf: NormalizedExtractedPdf | null = null;

  if (!input.extractionResult.ok) {
    const extractionFailure = validationRuleResultSchema.parse({
      ruleId: PDF_TEXT_EXTRACTION_RULE_ID,
      status: 'fail',
      severity: 'error',
      message: input.extractionResult.message,
      evidence: `Extraction error code: ${input.extractionResult.code}`,
    });
    rules = [extractionFailure];
  } else {
    normalizedPdf = normalizeExtractedPdfPages(input.extractionResult.extracted);
    const sufficiency = evaluateContentSufficiency(
      input.resume,
      input.extractionResult.extracted,
      input.sourceMode,
    );
    if (!sufficiency.sufficient) {
      rules = [sufficiency.ruleResult];
    } else {
      rules = runRulesOnExtractedPdf(
        input.resume,
        input.sourceMode,
        input.extractionResult.extracted,
        normalizedPdf,
        input.fontEmbeddingInspectionSupported,
        input.detectedFontNames,
      );
    }
  }

  const overallStatus = computeOverallStatus(rules);
  const report = validationReportSchema.parse({
    pdfHash: input.pdfHash,
    rulesVersion: VALIDATION_RULES_VERSION,
    expectedRevision: input.resume.revision,
    sourceMode: input.sourceMode,
    overallStatus,
    checkedAt: nowUtcTimestamp(),
    rules,
  });

  const resumeText = buildExpectedTextModel(input.resume, input.sourceMode)
    .anchors.map((anchor) => anchor.rawText)
    .join('\n');
  const ctx: CauseContext = {
    sourceMode: input.sourceMode,
    unsupportedScripts: detectUnsupportedLatexScripts(resumeText).map((w) => w.script),
    ...(input.extractionResult.ok ? {} : { extractionErrorCode: input.extractionResult.code }),
  };
  const checks = report.rules.map((rule) => enrichCheck(rule, ctx));
  const { severityCounts, statusCounts } = buildCounts(report.rules);

  return {
    report,
    checks,
    severityCounts,
    statusCounts,
    extractedText: normalizedPdf,
    disclaimer: ATS_VALIDATION_DISCLAIMER,
  };
}
