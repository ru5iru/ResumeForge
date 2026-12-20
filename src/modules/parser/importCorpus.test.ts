import { describe, expect, it } from 'vitest';
import { IMPORT_CORPUS } from './importCorpus';
import { scoreImportCorpus } from './importCorpusHarness';

describe('RF-280: 12-resume synthetic import corpus and baseline accuracy harness', () => {
  it('contains 12 synthetic resumes with zero real email domains', () => {
    expect(IMPORT_CORPUS).toHaveLength(12);
    for (const fixture of IMPORT_CORPUS) {
      expect(fixture.rawText).not.toMatch(/@(?:gmail|yahoo|outlook|hotmail)\.com/i);
    }
  });

  it('scores field-level import accuracy deterministically and reports wrong-but-unflagged assignments separately', () => {
    const first = scoreImportCorpus(IMPORT_CORPUS);
    const second = scoreImportCorpus(IMPORT_CORPUS);
    expect(second).toEqual(first);

    expect(first.fixtureCount).toBe(12);
    expect(first.totalFields).toBeGreaterThanOrEqual(40);
    // Zero silent wrong-but-unflagged assignments on the baseline
    expect(first.wrongUnflaggedFields).toBe(0);
    expect(
      first.correctFields +
        first.missingFields +
        first.wrongFlaggedFields +
        first.wrongUnflaggedFields,
    ).toBe(first.totalFields);

    // RF-281 improves over the RF-280 baseline (50/63) without increasing wrongUnflaggedFields (0)
    expect(first.correctFields).toBeGreaterThan(50);
    expect(first.correctFields).toBe(63);
    expect(first.wrongUnflaggedFields).toBe(0);
  });

  it('counts a wrong value not marked ambiguous as wrongUnflaggedFields', () => {
    const syntheticWrong = scoreImportCorpus([
      {
        id: 'synthetic-unflagged-mismatch',
        layoutKind: 'Mismatch probe',
        rawText: 'Name: Wrong Person\nEmail: wrong@example.invalid',
        expected: { fullName: 'Expected Person', email: 'expected@example.invalid' },
      },
    ]);
    expect(syntheticWrong.wrongUnflaggedFields).toBe(2);
    expect(syntheticWrong.wrongFlaggedFields).toBe(0);
  });
});
