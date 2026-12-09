import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import { DUPLICATE_TEXT_RULE_ID, evaluateDuplicateText } from './duplicateTextRule';
import { buildExpectedTextModel } from './expectedTextModel';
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

describe('duplicateTextRule (RF-123)', () => {
  it('does not flag legitimate repeated entries (e.g. multiple roles at the same employer)', () => {
    const base = createEmptyResumeDocument('Repeated Legitimate Entries');
    const resume = {
      ...base,
      experience: [
        {
          id: createId(),
          role: 'Senior Software Engineer',
          company: 'Analytical Engine Corporation',
          current: true,
          bullets: [{ id: createId(), text: 'Led distributed storage migration across clusters.' }],
        },
        {
          id: createId(),
          role: 'Software Engineer',
          company: 'Analytical Engine Corporation',
          current: false,
          bullets: [{ id: createId(), text: 'Built automated regression testing framework.' }],
        },
      ],
    };

    const expected = buildExpectedTextModel(resume, 'generated');
    const pdf = makePdf(
      'Experience\n' +
        'Senior Software Engineer — Analytical Engine Corporation\n' +
        'Led distributed storage migration across clusters.\n' +
        'Software Engineer — Analytical Engine Corporation\n' +
        'Built automated regression testing framework.',
    );

    const evaluation = evaluateDuplicateText(expected, pdf);
    expect(evaluation.ruleResult.ruleId).toBe(DUPLICATE_TEXT_RULE_ID);
    expect(evaluation.ruleResult.status).toBe('pass');
    expect(evaluation.unexpectedDuplicates).toHaveLength(0);
  });

  it('warns with evidence (never silently fails) when PDF text duplicates a single expected bullet', () => {
    const base = createEmptyResumeDocument('Duplicated Layer PDF');
    const resume = {
      ...base,
      experience: [
        {
          id: createId(),
          role: 'Staff Engineer',
          company: 'Deterministic Labs Inc.',
          current: true,
          bullets: [
            { id: createId(), text: 'Reduced PDF compile latency by 45% across all templates.' },
          ],
        },
      ],
    };

    const expected = buildExpectedTextModel(resume, 'generated');
    // Simulate PDF fake-bold double-printing the same bullet twice
    const duplicatedPdf = makePdf(
      'Experience\nStaff Engineer — Deterministic Labs Inc.\n' +
        'Reduced PDF compile latency by 45% across all templates.\n' +
        'Reduced PDF compile latency by 45% across all templates.',
    );

    const evaluation = evaluateDuplicateText(expected, duplicatedPdf);
    expect(evaluation.ruleResult.status).toBe('warn');
    expect(evaluation.ruleResult.severity).toBe('warning');
    expect(evaluation.unexpectedDuplicates).toHaveLength(1);
    expect(evaluation.unexpectedDuplicates[0]?.expectedCount).toBe(1);
    expect(evaluation.unexpectedDuplicates[0]?.actualCount).toBe(2);
    expect(evaluation.ruleResult.evidence).toContain('expected 1x, extracted 2x');
  });
});
