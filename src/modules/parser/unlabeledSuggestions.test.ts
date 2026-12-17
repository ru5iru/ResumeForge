import { describe, expect, it } from 'vitest';
import {
  acceptAllUnambiguous,
  createInitialReviewState,
} from '../../components/import/reviewModel';
import { parseResume } from './parseResume';
import {
  suggestUnlabeledCertification,
  suggestUnlabeledEducation,
  suggestUnlabeledExperience,
  suggestUnlabeledName,
  suggestUnlabeledProject,
} from './unlabeledSuggestions';

describe('unlabeledSuggestions (RF-196)', () => {
  it('suggests common unlabeled name, experience, education, project, and certification layouts as ambiguous', () => {
    const raw = [
      'Jordan Taylor',
      'jordan.taylor@example.invalid',
      '',
      'EXPERIENCE',
      'Senior Engineer | Acme Ltd | 2021 - Present',
      '- Built deterministic local tools',
      '',
      'Staff Architect, Northwind Labs',
      '- Designed offline storage',
      '',
      'EDUCATION',
      'B.Sc. Computer Science, State University, 2016 - 2020',
      '',
      'PROJECTS',
      'ResumeForge - Local-first resume builder',
      '',
      'CERTIFICATIONS',
      'AWS Solutions Architect | Amazon Web Services | 2024',
    ].join('\n');

    const report = parseResume(raw);
    const initial = createInitialReviewState(report);

    // Name suggested, but marked ambiguous and pending
    expect(initial.fullName.value).toBe('Jordan Taylor');
    expect(initial.fullName.ambiguous).toBe(true);
    expect(initial.fullName.decision).toBe('pending');

    // Experience blocks suggested from pipe and comma layouts, both marked ambiguous
    expect(initial.experience).toHaveLength(2);
    expect(initial.experience[0]?.value.role).toBe('Senior Engineer');
    expect(initial.experience[0]?.value.company).toBe('Acme Ltd');
    expect(initial.experience[0]?.value.current).toBe(true);
    expect(initial.experience[0]?.value.start).toEqual({ year: 2021 });
    expect(initial.experience[0]?.ambiguous).toBe(true);

    expect(initial.experience[1]?.value.role).toBe('Staff Architect');
    expect(initial.experience[1]?.value.company).toBe('Northwind Labs');
    expect(initial.experience[1]?.ambiguous).toBe(true);

    // Education suggested from comma layout with years, marked ambiguous
    expect(initial.education[0]?.value.qualification).toBe('B.Sc. Computer Science');
    expect(initial.education[0]?.value.institution).toBe('State University');
    expect(initial.education[0]?.value.start).toEqual({ year: 2016 });
    expect(initial.education[0]?.value.end).toEqual({ year: 2020 });
    expect(initial.education[0]?.ambiguous).toBe(true);

    // Project suggested from dash layout, marked ambiguous
    expect(initial.projects[0]?.value.title).toBe('ResumeForge');
    expect(initial.projects[0]?.value.description).toBe('Local-first resume builder');
    expect(initial.projects[0]?.ambiguous).toBe(true);

    // Certification suggested from pipe layout, marked ambiguous
    expect(initial.certifications[0]?.value.name).toBe('AWS Solutions Architect');
    expect(initial.certifications[0]?.value.issuer).toBe('Amazon Web Services');
    expect(initial.certifications[0]?.value.issued).toEqual({ year: 2024 });
    expect(initial.certifications[0]?.ambiguous).toBe(true);

    // CRITICAL RF-196 invariant: Accept unambiguous applies NONE of the unlabeled suggestions
    const afterAuto = acceptAllUnambiguous(initial);
    expect(afterAuto.email.decision).toBe('accepted'); // unambiguous email IS accepted
    expect(afterAuto.fullName.decision).toBe('pending');
    expect(afterAuto.experience[0]?.decision).toBe('pending');
    expect(afterAuto.experience[1]?.decision).toBe('pending');
    expect(afterAuto.education[0]?.decision).toBe('pending');
    expect(afterAuto.projects[0]?.decision).toBe('pending');
    expect(afterAuto.certifications[0]?.decision).toBe('pending');
  });

  it('returns null without inventing facts for noisy or already-labeled inputs', () => {
    expect(
      suggestUnlabeledName([
        {
          lineNumber: 1,
          raw: 'user@example.invalid',
          normalized: 'user@example.invalid',
          isBlank: false,
          startOffset: 0,
          endOffset: 20,
        },
        {
          lineNumber: 2,
          raw: '12345 Main Street',
          normalized: '12345 Main Street',
          isBlank: false,
          startOffset: 21,
          endOffset: 38,
        },
      ]),
    ).toBeNull();

    expect(
      suggestUnlabeledExperience({
        company: 'Already Labeled',
        role: '',
        current: false,
        bullets: [],
        unparsedLines: [
          {
            lineNumber: 2,
            raw: 'Noise, Line',
            normalized: 'Noise, Line',
            isBlank: false,
            startOffset: 0,
            endOffset: 11,
          },
        ],
        lineRange: { startLine: 1, endLine: 2 },
      }),
    ).toBeNull();

    expect(
      suggestUnlabeledEducation({
        institution: '',
        qualification: '',
        unparsedLines: [
          {
            lineNumber: 2,
            raw: 'Single unstructured line',
            normalized: 'Single unstructured line',
            isBlank: false,
            startOffset: 0,
            endOffset: 24,
          },
        ],
        lineRange: { startLine: 2, endLine: 2 },
      }),
    ).toBeNull();

    expect(
      suggestUnlabeledProject({
        title: 'Existing',
        technologies: [],
        links: [],
        bullets: [],
        unparsedLines: [],
        lineRange: { startLine: 1, endLine: 1 },
      }),
    ).toBeNull();

    expect(
      suggestUnlabeledCertification({
        name: 'Existing Cert',
        unparsedLines: [],
        lineRange: { startLine: 1, endLine: 1 },
      }),
    ).toBeNull();
  });
});

describe('role and company order (RF-253)', () => {
  const suggest = (raw: string) =>
    suggestUnlabeledExperience(
      parseResume(`Experience\n${raw}\n- Built things`).candidates.experience[0]!,
    );

  it.each([
    ['Acme Corp\tSenior Engineer\tJan 2020 - Present', 'Senior Engineer', 'Acme Corp'],
    ['Senior Engineer\tAcme Corp\tJan 2020 - Present', 'Senior Engineer', 'Acme Corp'],
    ['Northstar Labs | Product Designer', 'Product Designer', 'Northstar Labs'],
    ['Globex Ltd, Fellow', 'Fellow', 'Globex Ltd'],
    ['Staff Engineer, Initech', 'Staff Engineer', 'Initech'],
    ['Something, Somewhere', 'Something', 'Somewhere'],
  ])('reads %j', (raw, role, company) => {
    expect(suggest(raw)).toMatchObject({ role, company });
  });
});
