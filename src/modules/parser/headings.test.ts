import { describe, expect, it } from 'vitest';
import { classifyHeadingLine, detectSections } from './headings';
import { normalizeParsingCopy } from './normalize';

describe('classifyHeadingLine and detectSections', () => {
  it('maps known heading aliases (including markdown and trailing colons) to canonical section keys', () => {
    expect(classifyHeadingLine('WORK EXPERIENCE')).toEqual({
      kind: 'known',
      sectionKey: 'experience',
      headingText: 'WORK EXPERIENCE',
    });
    expect(classifyHeadingLine('## Technical Skills')).toEqual({
      kind: 'known',
      sectionKey: 'skills',
      headingText: 'Technical Skills',
    });
    expect(classifyHeadingLine('Licenses & Certifications:')).toEqual({
      kind: 'known',
      sectionKey: 'certifications',
      headingText: 'Licenses & Certifications',
    });
    expect(classifyHeadingLine('Professional Summary')).toEqual({
      kind: 'known',
      sectionKey: 'summary',
      headingText: 'Professional Summary',
    });
  });

  it('retains unknown headings as unknown sections without dropping them and ignores labeled key-value lines', () => {
    expect(classifyHeadingLine('Name: Alex Example')).toBeNull();
    expect(classifyHeadingLine('- Built distributed queue')).toBeNull();
    expect(classifyHeadingLine('VOLUNTEERING')).toEqual({
      kind: 'known',
      sectionKey: 'volunteer',
      headingText: 'VOLUNTEERING',
    });
    expect(classifyHeadingLine('CONFERENCE TALKS')).toEqual({
      kind: 'unknown',
      sectionKey: null,
      headingText: 'CONFERENCE TALKS',
    });
    expect(classifyHeadingLine('Speaking Engagements:')).toEqual({
      kind: 'unknown',
      sectionKey: null,
      headingText: 'Speaking Engagements',
    });
  });

  it('segments header lines and known + unknown sections with exact 1-based line ranges', () => {
    const raw = [
      'Name: Alex Example',
      'Email: alex@example.invalid',
      '',
      'EXPERIENCE',
      'Acme Corp — Senior Engineer (2022 - Present)',
      '- Built deterministic parser',
      '',
      'CONFERENCE TALKS',
      'Open-source maintainer',
    ].join('\n');

    const doc = normalizeParsingCopy(raw);
    const segmented = detectSections(doc);

    expect(segmented.headerLines.map((l) => l.lineNumber)).toEqual([1, 2, 3]);
    expect(segmented.sections).toHaveLength(2);

    expect(segmented.sections[0]).toMatchObject({
      kind: 'known',
      sectionKey: 'experience',
      headingText: 'EXPERIENCE',
      lineRange: { startLine: 4, endLine: 7 },
    });
    expect(segmented.sections[1]).toMatchObject({
      kind: 'unknown',
      sectionKey: null,
      headingText: 'CONFERENCE TALKS',
      lineRange: { startLine: 8, endLine: 9 },
    });
  });
});
