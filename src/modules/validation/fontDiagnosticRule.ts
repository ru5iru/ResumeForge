import { validationRuleResultSchema, type ValidationRuleResult } from '../core';
import type { ExtractedPdfText } from './pdfTextExtractor';

export const FONT_DIAGNOSTIC_RULE_ID = 'ats.font-unicode';

export const FONT_EMBEDDING_UNSUPPORTED_CAVEAT =
  'Full PDF font-embedding and ToUnicode CMap table inspection is not supported in browser PDF.js; marked not assessed rather than passed.';

export interface FontDiagnosticInput {
  readonly extracted: ExtractedPdfText;
  readonly fontEmbeddingInspectionSupported?: boolean;
  readonly detectedFontNames?: readonly string[];
}

export interface FontDiagnosticEvaluation {
  readonly ruleResult: ValidationRuleResult;
  readonly replacementCharCount: number;
  readonly privateUseCharCount: number;
  readonly embeddingInspected: boolean;
}

/**
 * Inspects extracted PDF text for broken Unicode mapping artifacts (`\uFFFD`
 * replacement glyphs and Private Use Area glyphs) and reports font-embedding
 * inspection honestly: when embedding inspection is unsupported, never marks
 * the check as `pass` — marks it `not_assessed` instead.
 */
export function evaluateFontDiagnostic(input: FontDiagnosticInput): FontDiagnosticEvaluation {
  const embeddingInspected = input.fontEmbeddingInspectionSupported === true;
  const text = input.extracted.fullText;

  let replacementCharCount = 0;
  let privateUseCharCount = 0;

  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code === 0xfffd) {
      replacementCharCount += 1;
    } else if (code >= 0xe000 && code <= 0xf8ff) {
      privateUseCharCount += 1;
    }
  }

  const corruptedTotal = replacementCharCount + privateUseCharCount;
  if (corruptedTotal > 0) {
    const isSevere = replacementCharCount >= 5 || corruptedTotal >= 10;
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: FONT_DIAGNOSTIC_RULE_ID,
      status: isSevere ? 'fail' : 'warn',
      severity: isSevere ? 'error' : 'warning',
      message: `Detected ${corruptedTotal} unmapped Unicode glyph(s) (${replacementCharCount} replacement, ${privateUseCharCount} private-use) in extracted PDF text.`,
      evidence: `Replacement glyphs (U+FFFD): ${replacementCharCount}; Private Use Area glyphs (U+E000-U+F8FF): ${privateUseCharCount}`,
      ...(!embeddingInspected ? { caveat: FONT_EMBEDDING_UNSUPPORTED_CAVEAT } : {}),
    });

    return {
      ruleResult,
      replacementCharCount,
      privateUseCharCount,
      embeddingInspected,
    };
  }

  if (!embeddingInspected) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: FONT_DIAGNOSTIC_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message:
        'No broken Unicode replacement or private-use glyphs were found, but PDF font-embedding inspection is unsupported in this environment.',
      caveat: FONT_EMBEDDING_UNSUPPORTED_CAVEAT,
    });
    return {
      ruleResult,
      replacementCharCount,
      privateUseCharCount,
      embeddingInspected,
    };
  }

  const fontNames = (input.detectedFontNames ?? []).filter((f) => f.trim().length > 0);
  if (fontNames.length === 0) {
    const ruleResult = validationRuleResultSchema.parse({
      ruleId: FONT_DIAGNOSTIC_RULE_ID,
      status: 'not_assessed',
      severity: 'info',
      message: 'No font metadata was reported for this PDF; font embedding could not be verified.',
    });
    return {
      ruleResult,
      replacementCharCount,
      privateUseCharCount,
      embeddingInspected,
    };
  }

  const ruleResult = validationRuleResultSchema.parse({
    ruleId: FONT_DIAGNOSTIC_RULE_ID,
    status: 'pass',
    severity: 'info',
    message: `Verified Unicode text mapping with ${fontNames.length} reported embedded font(s) and zero unmapped glyphs.`,
    evidence: `Detected fonts: ${fontNames.slice(0, 6).join(', ')}`,
  });

  return {
    ruleResult,
    replacementCharCount,
    privateUseCharCount,
    embeddingInspected,
  };
}
