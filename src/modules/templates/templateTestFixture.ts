import {
  createCustomSection,
  createEmptyCertificationEntry,
  createEmptyEducationEntry,
  createEmptyExperienceEntry,
  createEmptyProjectEntry,
  createEmptyResumeDocument,
  createEmptySkillCategory,
  createId,
  toCustomSectionKey,
} from '../core';
import type { ResumeDocument } from '../core';

export function createSyntheticFullResumeFixture(): ResumeDocument {
  const custom = createCustomSection('Patents', ['US-SYN-884422: Deterministic Local Compiler']);
  const customKey = toCustomSectionKey(custom.id);
  const base = createEmptyResumeDocument('Synthetic Staff Engineer Resume');

  return {
    ...base,
    contact: {
      fullName: 'Jordan Taylor',
      email: 'jordan@example.invalid',
      phone: '+1 555-0199',
      location: 'Seattle, WA',
      links: [{ id: createId(), label: 'Portfolio', url: 'https://example.invalid/jordan' }],
    },
    summary:
      'Principal engineer building local-first WebAssembly tools.\n\nFocused on ATS clarity.',
    experience: [
      {
        ...createEmptyExperienceEntry(),
        company: 'Northstar Systems',
        role: 'Staff Software Engineer',
        location: 'Seattle, WA',
        start: { year: 2022, month: 3 },
        current: true,
        bullets: [
          { id: createId(), text: 'Engineered 100% offline LaTeX compilation in WebAssembly.' },
          { id: createId(), text: 'Reduced p95 build latency by 45% across 4 templates.' },
        ],
      },
    ],
    education: [
      {
        ...createEmptyEducationEntry(),
        institution: 'Pacific Institute of Technology',
        qualification: 'B.Sc.',
        field: 'Computer Science',
        start: { year: 2016 },
        end: { year: 2020 },
        grade: '3.9 / 4.0',
      },
    ],
    skills: [
      {
        ...createEmptySkillCategory(),
        label: 'Languages',
        items: [
          { id: createId(), text: 'TypeScript' },
          { id: createId(), text: 'C++' },
          { id: createId(), text: 'C#' },
          { id: createId(), text: '.NET' },
        ],
      },
    ],
    projects: [
      {
        ...createEmptyProjectEntry(),
        title: 'ResumeForge',
        description: 'Local-first deterministic resume builder.',
        links: [{ id: createId(), label: 'Source', url: 'https://example.invalid/resumeforge' }],
        technologies: [{ id: createId(), text: 'TypeScript' }],
        bullets: [{ id: createId(), text: 'Zero backend or AI dependencies.' }],
      },
    ],
    certifications: [
      {
        ...createEmptyCertificationEntry(),
        name: 'Certified Kubernetes Administrator',
        issuer: 'CNCF',
        issued: { year: 2024, month: 6 },
        url: 'https://example.invalid/cka',
      },
    ],
    achievements: [{ id: createId(), text: 'Open-Source Reliability Award 2025' }],
    languages: [{ id: createId(), text: 'English (Native)' }],
    publications: [
      { id: createId(), text: 'Deterministic Document Pipelines in the Browser, 2026' },
    ],
    customSections: [custom],
    sectionOrder: [...base.sectionOrder, customKey],
  };
}

export const EXPECTED_FIXTURE_ANCHORS = [
  'Jordan Taylor',
  'jordan@example.invalid',
  'Summary',
  'Principal engineer building local-first WebAssembly tools.',
  'Experience',
  'Staff Software Engineer',
  'Northstar Systems',
  'Mar 2022 -- Present',
  'Education',
  'Pacific Institute of Technology',
  '2016 -- 2020',
  'Skills',
  'C++',
  'C\\#',
  '.NET',
  'Projects',
  'ResumeForge',
  'Certifications',
  'Certified Kubernetes Administrator',
  'Achievements',
  'Languages',
  'Publications',
  'Patents',
  'US-SYN-884422',
] as const;
