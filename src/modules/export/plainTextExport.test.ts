import { describe, expect, it } from 'vitest';
import {
  createEmptyEducationEntry,
  createEmptyExperienceEntry,
  createEmptyResumeDocument,
  createEmptySkillCategory,
  createEmptyVolunteerEntry,
  createId,
} from '../core';
import { parseResume } from '../parser';
import { buildPlainTextDownload, renderResumeToPlainText } from './plainTextExport';

describe('RF-286: plain-text export for application forms', () => {
  it('follows sectionOrder and hiddenSections, uses simple headings and - bullets, and round-trips through parseResume()', () => {
    const base = createEmptyResumeDocument('Plain Text CV');
    const doc = {
      ...base,
      contact: {
        fullName: 'Jordan Plain',
        email: 'jordan.plain@example.invalid',
        phone: '+1 555-010-0123',
        location: 'Portland, OR',
        links: [{ id: createId(), label: 'GitHub', url: 'https://example.invalid/jplain' }],
      },
      summary: 'Systems engineer building offline web tools.',
      experience: [
        {
          ...createEmptyExperienceEntry(),
          role: 'Staff Engineer',
          company: 'Northstar Systems',
          start: { year: 2022, month: 1 },
          current: true,
          bullets: [{ id: createId(), text: 'Shipped local-first document exports.' }],
        },
      ],
      education: [
        {
          ...createEmptyEducationEntry(),
          institution: 'Pacific State University',
          qualification: 'B.Sc.',
          field: 'Computer Science',
          start: { year: 2015 },
          end: { year: 2019 },
        },
      ],
      skills: [
        {
          ...createEmptySkillCategory(),
          label: 'Languages',
          items: [
            { id: createId(), text: 'TypeScript' },
            { id: createId(), text: 'Rust' },
          ],
        },
      ],
      volunteer: [
        {
          ...createEmptyVolunteerEntry(),
          organization: 'Civic Code',
          role: 'Mentor',
          start: { year: 2023 },
          current: true,
          bullets: [{ id: createId(), text: 'Mentored students on open-source.' }],
        },
      ],
      sectionOrder: [
        'skills',
        'experience',
        'volunteer',
        'education',
        'summary',
        'projects',
        'certifications',
        'achievements',
        'languages',
        'publications',
      ] as typeof base.sectionOrder,
      hiddenSections: ['education'] as typeof base.hiddenSections,
    };

    const txt = renderResumeToPlainText(doc);
    // Respects sectionOrder (SKILLS before EXPERIENCE before VOLUNTEERING before SUMMARY)
    expect(txt.indexOf('SKILLS')).toBeLessThan(txt.indexOf('EXPERIENCE'));
    expect(txt.indexOf('EXPERIENCE')).toBeLessThan(txt.indexOf('VOLUNTEERING & LEADERSHIP'));
    expect(txt.indexOf('VOLUNTEERING & LEADERSHIP')).toBeLessThan(txt.indexOf('SUMMARY'));
    // Respects hiddenSections (EDUCATION omitted)
    expect(txt).not.toContain('EDUCATION');
    expect(txt).not.toContain('Pacific State University');
    // Uses simple `- ` bullets
    expect(txt).toContain('- Shipped local-first document exports.');

    // Round-trips through parseResume() to the same key fields
    const reparsed = parseResume(txt);
    expect(reparsed.candidates.names[0]?.value).toBe('Jordan Plain');
    expect(reparsed.candidates.emails[0]?.value).toBe('jordan.plain@example.invalid');
    expect(reparsed.candidates.experience[0]?.role).toBe('Staff Engineer');
    expect(reparsed.candidates.experience[0]?.company).toBe('Northstar Systems');
    expect(reparsed.candidates.skills[0]?.items).toEqual(['TypeScript', 'Rust']);
    expect(reparsed.candidates.volunteer[0]?.company).toBe('Civic Code');
    expect(reparsed.candidates.summary?.text).toBe('Systems engineer building offline web tools.');

    // UTF-8 downloadable artifact
    const artifact = buildPlainTextDownload(doc);
    expect(artifact.filename).toBe('plain-text-cv.txt');
    expect(artifact.mimeType).toBe('text/plain;charset=utf-8');
    expect(artifact.byteLength).toBeGreaterThan(0);
  });
});
