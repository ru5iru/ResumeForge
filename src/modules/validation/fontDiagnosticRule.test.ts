import { describe, expect, it } from 'vitest';
import {
  evaluateFontDiagnostic,
  FONT_DIAGNOSTIC_RULE_ID,
  FONT_EMBEDDING_UNSUPPORTED_CAVEAT,
} from './fontDiagnosticRule';
import type { ExtractedPdfText } from './pdfTextExtractor';

function makeExtracted(fullText: string): ExtractedPdfText {
  return {
    pageCount: 1,
    pages: [{ pageNumber: 1, width: 612, height: 792, items: [], text: fullText }],
    fullText,
    totalNonWhitespaceChars: fullText.replace(/\s+/g, '').length,
  };
}

describe('fontDiagnosticRule (RF-125)', () => {
  it('marks unsupported font embedding inspection as not_assessed rather than passed', () => {
    const evaluation = evaluateFontDiagnostic({
      extracted: makeExtracted('Ada Lovelace\nExperience\nStaff Engineer'),
      fontEmbeddingInspectionSupported: false,
    });

    expect(evaluation.ruleResult.ruleId).toBe(FONT_DIAGNOSTIC_RULE_ID);
    expect(evaluation.ruleResult.status).toBe('not_assessed');
    expect(evaluation.ruleResult.status).not.toBe('pass');
    expect(evaluation.ruleResult.caveat).toBe(FONT_EMBEDDING_UNSUPPORTED_CAVEAT);
    expect(evaluation.embeddingInspected).toBe(false);
  });

  it('flags replacement (U+FFFD) and Private Use Area glyphs with concrete counts', () => {
    const warnEval = evaluateFontDiagnostic({
      extracted: makeExtracted('Ada Lovelace \uE001 icon and \uFFFD glyph'),
    });
    expect(warnEval.ruleResult.status).toBe('warn');
    expect(warnEval.replacementCharCount).toBe(1);
    expect(warnEval.privateUseCharCount).toBe(1);
    expect(warnEval.ruleResult.evidence).toContain('U+FFFD');

    const failEval = evaluateFontDiagnostic({
      extracted: makeExtracted('Broken text \uFFFD\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD'),
    });
    expect(failEval.ruleResult.status).toBe('fail');
    expect(failEval.ruleResult.severity).toBe('error');
    expect(failEval.replacementCharCount).toBe(6);
  });

  it('passes only when font embedding inspection is supported, fonts are reported, and Unicode is clean', () => {
    const passEval = evaluateFontDiagnostic({
      extracted: makeExtracted('Clean Unicode Resume Text'),
      fontEmbeddingInspectionSupported: true,
      detectedFontNames: ['LMRoman10-Regular', 'LMRoman10-Bold'],
    });
    expect(passEval.ruleResult.status).toBe('pass');
    expect(passEval.ruleResult.evidence).toContain('LMRoman10-Regular');
  });
});
