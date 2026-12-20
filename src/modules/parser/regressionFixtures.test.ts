import { describe, expect, it } from 'vitest';
import ambiguousFixture from '../../../fixtures/parser/ambiguous.txt?raw';
import labeledFixture from '../../../fixtures/parser/labeled.txt?raw';
import mixedFixture from '../../../fixtures/parser/mixed.txt?raw';
import sparseFixture from '../../../fixtures/parser/sparse.txt?raw';
import unicodeFixture from '../../../fixtures/parser/unicode.txt?raw';
import { parseResume } from './parseResume';

const FIXTURES = [
  ['labeled', labeledFixture],
  ['sparse', sparseFixture],
  ['mixed', mixedFixture],
  ['ambiguous', ambiguousFixture],
  ['unicode', unicodeFixture],
] as const;

describe('parser regression fixtures (RF-065)', () => {
  it.each(FIXTURES)(
    '%s fixture produces strictly deterministic output and zero silent line loss',
    (_name, raw) => {
      const firstRun = parseResume(raw);
      const secondRun = parseResume(raw);

      // Strict determinism across repeated parses
      expect(secondRun).toEqual(firstRun);
      expect(firstRun.document.rawText).toBe(raw);

      // Zero silent line loss: every non-blank line is mapped OR unparsed (and never both)
      const nonBlankLineNumbers = firstRun.document.lines
        .filter((line) => !line.isBlank)
        .map((line) => line.lineNumber);

      const mappedSet = new Set(firstRun.mappedLineNumbers);
      const unparsedSet = new Set(firstRun.unparsedLines.map((l) => l.lineNumber));

      for (const ln of unparsedSet) {
        expect(mappedSet.has(ln)).toBe(false);
      }

      const union = new Set([...mappedSet, ...unparsedSet]);
      expect(union.size).toBe(nonBlankLineNumbers.length);
      for (const ln of nonBlankLineNumbers) {
        expect(union.has(ln)).toBe(true);
      }
    },
  );

  it('labeled fixture maps all sections cleanly with zero unparsed lines and preserves C++/C#/.NET/R&D', () => {
    const report = parseResume(labeledFixture);
    expect(report.unparsedLines).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.candidates.names[0]?.value).toBe('Alex Example');
    expect(report.candidates.experience).toHaveLength(1);
    expect(report.candidates.education).toHaveLength(1);
    expect(report.candidates.projects).toHaveLength(1);
    expect(report.candidates.certifications).toHaveLength(1);
    expect(report.candidates.achievements).toHaveLength(1);
    expect(report.candidates.languages).toHaveLength(1);
    expect(report.candidates.publications).toHaveLength(1);

    const allSkills = report.candidates.skills.flatMap((g) => g.items);
    expect(allSkills).toContain('C++');
    expect(allSkills).toContain('C#');
    expect(allSkills).toContain('.NET');
    expect(allSkills).toContain('R&D');
  });

  it('sparse fixture extracts present fields without fabricating missing sections', () => {
    const report = parseResume(sparseFixture);
    expect(report.candidates.names[0]?.value).toBe('Jordan Example');
    expect(report.candidates.summary?.text).toBe('Software engineer seeking backend roles.');
    expect(report.candidates.experience).toEqual([]);
    expect(report.candidates.education).toEqual([]);
    expect(report.candidates.emails).toEqual([]);
  });

  it('mixed fixture parses VOLUNTEERING as standard volunteer section and retains unlabeled lines for review', () => {
    const report = parseResume(mixedFixture);
    expect(report.candidates.volunteer.length).toBeGreaterThanOrEqual(1);
    expect(report.unparsedLines.map((l) => l.normalized)).toEqual([
      'Unlabeled Portfolio Tagline',
      'Unlabeled Consulting Engagement',
    ]);
  });

  it('ambiguous fixture never guesses name/dates/degrees, rejects unsafe URLs, and retains all contact candidates', () => {
    const report = parseResume(ambiguousFixture);
    expect(report.candidates.names).toEqual([]);
    expect(report.candidates.emails).toHaveLength(2);
    expect(report.candidates.phones).toHaveLength(2);
    expect(report.candidates.phones[0]?.value).toBe('(555) 010-1234');
    expect(report.candidates.urls.map((u) => u.value)).toEqual(['https://safe.example.invalid/cv']);
    expect(report.candidates.education[0]?.qualification).toBe('');
    expect(report.warnings.some((w) => w.includes('Ambiguous numeric date'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('End date precedes start date'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('unsafe URL scheme'))).toBe(true);
  });

  it('unicode fixture preserves Latin-1 and Latin Extended-A characters verbatim', () => {
    const report = parseResume(unicodeFixture);
    expect(report.candidates.names[0]?.value).toBe('Renée Müller');
    expect(report.candidates.summary?.text).toContain('Łukasz Nowak');
    expect(report.candidates.summary?.text).toContain('São Paulo');
    expect(report.candidates.experience[0]?.company).toBe('Café Systems GmbH');
    expect(report.candidates.experience[0]?.location).toBe('Zürich');
  });
});
