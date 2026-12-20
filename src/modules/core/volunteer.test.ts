import { describe, expect, it } from 'vitest';
import { buildFullBackupExport, parseBackupJson } from '../backup';
import { parseResume } from '../parser';
import { BUILTIN_TEMPLATES } from '../templates';
import { createId } from './ids';
import { createEmptyResumeDocument, parseResumeDocument } from './resume';
import { createEmptyVolunteerEntry } from './volunteer';

describe('RF-278: Volunteering & Leadership section (ADR-0007)', () => {
  it('loads legacy v1 documents without volunteer by appending volunteer to sectionOrder and hiding it when empty', () => {
    const fresh = createEmptyResumeDocument('Legacy Resume');
    const legacy: Record<string, unknown> = {
      ...fresh,
      sectionOrder: fresh.sectionOrder.filter((k) => k !== 'volunteer'),
      hiddenSections: [],
    };
    delete legacy.volunteer;

    const parsed = parseResumeDocument(legacy);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.value.volunteer).toEqual([]);
    expect(parsed.value.sectionOrder[parsed.value.sectionOrder.length - 1]).toBe('volunteer');
    expect(parsed.value.hiddenSections).toContain('volunteer');
  });

  it('renders volunteer entries across all 7 templates and round-trips through backup export/import', async () => {
    const base = createEmptyResumeDocument('Volunteer Resume');
    const doc = {
      ...base,
      contact: { ...base.contact, fullName: 'Jordan Volunteer' },
      volunteer: [
        {
          ...createEmptyVolunteerEntry(),
          organization: 'Open Source Mentors Guild',
          role: 'Lead Technical Mentor',
          start: { year: 2022, month: 3 },
          current: true,
          bullets: [{ id: createId(), text: 'Mentored 24 students on accessible web tooling.' }],
        },
      ],
    };

    for (const tpl of BUILTIN_TEMPLATES) {
      const rendered = tpl.render({
        ...doc,
        layout: { ...doc.layout, templateId: tpl.metadata.id },
      });
      expect(rendered.source, `${tpl.metadata.id} missing heading`).toContain(
        'Volunteering \\& Leadership',
      );
      expect(rendered.source, `${tpl.metadata.id} missing role`).toContain('Lead Technical Mentor');
      expect(rendered.source, `${tpl.metadata.id} missing org`).toContain(
        'Open Source Mentors Guild',
      );
      expect(rendered.source, `${tpl.metadata.id} missing bullet`).toContain(
        'Mentored 24 students on accessible web tooling.',
      );
    }

    const exported = await buildFullBackupExport({
      resumes: [doc],
      sourceOverrides: [],
      versions: [],
      artifacts: [],
      preferences: [],
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const restored = await parseBackupJson(exported.json);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.envelope.payload.resumes[0]?.volunteer).toHaveLength(1);
    expect(restored.envelope.payload.resumes[0]?.volunteer[0]?.organization).toBe(
      'Open Source Mentors Guild',
    );
  });

  it('recognizes Volunteering & Leadership heading aliases in the parser', () => {
    const report = parseResume(
      [
        'Name: Alex Rivera',
        '',
        'Volunteering & Leadership',
        'Organization: Civic Tech Collective',
        'Role: Chapter Organizer',
        'Dates: Jan 2021 - Present',
        '- Organized monthly accessibility workshops.',
      ].join('\n'),
    );

    expect(report.candidates.volunteer).toHaveLength(1);
    expect(report.candidates.volunteer[0]?.company).toBe('Civic Tech Collective');
    expect(report.candidates.volunteer[0]?.role).toBe('Chapter Organizer');
    expect(report.candidates.volunteer[0]?.bullets[0]?.text).toBe(
      'Organized monthly accessibility workshops.',
    );
  });
});
