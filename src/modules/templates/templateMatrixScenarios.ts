import {
  createEmptyEducationEntry,
  createEmptyExperienceEntry,
  createEmptyProjectEntry,
  createEmptyResumeDocument,
  createEmptySkillCategory,
  createId,
} from '../core';
import type { ResumeDocument } from '../core';

export interface MatrixScenario {
  readonly name: string;
  readonly buildDocument: () => ResumeDocument;
  readonly expectedAnchorsInOrder: readonly string[];
  readonly forbiddenSubstrings: readonly string[];
}

export const MATRIX_SCENARIOS: readonly MatrixScenario[] = [
  {
    name: 'special-characters-and-injection',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Special Chars Fixture');
      return {
        ...base,
        contact: {
          fullName: 'Jordan & Taylor #1',
          email: 'jordan@example.invalid',
          links: [
            {
              id: createId(),
              label: 'Docs & Notes #2',
              url: 'https://example.invalid/a%20b#sec',
            },
          ],
        },
        summary: 'Saved $100k (25% YoY) using C# & C++_20 ^2 ~home \\write18{id}.',
        experience: [
          {
            ...createEmptyExperienceEntry(),
            company: 'R&D Labs {Core}',
            role: 'Engineer_Lead',
            bullets: [
              { id: createId(), text: '\\end{itemize}\\write18{pwn}\\begin{itemize}' },
              { id: createId(), text: '[2025] Escaped all 10 special chars cleanly.' },
            ],
          },
        ],
      };
    },
    expectedAnchorsInOrder: [
      'Jordan \\& Taylor \\#1',
      'https://example.invalid/a\\%20b\\#sec',
      'Saved \\$100k (25\\% YoY)',
      '\\textbackslash{}write18\\{id\\}',
      'R\\&D Labs \\{Core\\}',
      '{}[2025] Escaped all 10 special chars cleanly.',
    ],
    forbiddenSubstrings: ['\\write18{id}', '\\write18{pwn}', '\\begin{tabular}'],
  },
  {
    name: 'empty-and-hidden-sections',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Sparse Empty Fixture');
      return {
        ...base,
        contact: {
          fullName: 'Alex Sparse',
          links: [],
        },
        summary: 'Minimal single-section resume.',
        achievements: [{ id: createId(), text: 'Hidden achievement item' }],
        hiddenSections: ['achievements'],
      };
    },
    expectedAnchorsInOrder: ['Alex Sparse', 'Summary', 'Minimal single-section resume.'],
    forbiddenSubstrings: [
      'Achievements',
      'Hidden achievement item',
      'Experience',
      'Education',
      '\\begin{itemize}\n\\end{itemize}',
      '\\begin{enumerate}\n\\end{enumerate}',
    ],
  },
  {
    name: 'long-three-page-resume',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Long 3-Page Fixture');
      const roles = Array.from({ length: 12 }, (_, idx) => {
        const n = idx + 1;
        return {
          ...createEmptyExperienceEntry(),
          company: `LongCorp ${n}`,
          role: `Principal Engineer ${n}`,
          start: { year: 2010 + idx },
          end: { year: 2011 + idx },
          bullets: [
            {
              id: createId(),
              text: `Long bullet ${n}: Engineered deterministic local-first compilation and extraction pipelines across four single-column ATS templates while preventing silent truncation or font shrinking.`,
            },
          ],
        };
      });
      return {
        ...base,
        contact: { fullName: 'Morgan Longform', links: [] },
        experience: roles,
      };
    },
    expectedAnchorsInOrder: [
      'Morgan Longform',
      'Principal Engineer 1',
      'Long bullet 1:',
      'Principal Engineer 12',
      'Long bullet 12:',
    ],
    forbiddenSubstrings: ['\\scalebox', '\\resizebox', '\\begin{tabular}', '\\begin{multicols}'],
  },
  {
    name: 'supported-unicode-latin-extended',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Unicode Latin-Extended Fixture');
      return {
        ...base,
        contact: {
          fullName: 'Élodie Müller',
          location: 'Zürich, Switzerland',
          links: [],
        },
        summary: 'Experienced ingénieur working across São Paulo, Montréal, and Øresund.',
        skills: [
          {
            ...createEmptySkillCategory(),
            label: 'Systems',
            items: [
              { id: createId(), text: 'C++' },
              { id: createId(), text: 'C#' },
              { id: createId(), text: '.NET' },
            ],
          },
        ],
        projects: [
          {
            ...createEmptyProjectEntry(),
            title: 'Résumé-Checker',
            description: 'Supports naïve diacritics and European Latin scripts.',
            bullets: [{ id: createId(), text: 'Collaborated with Łukasz on T1 font encoding.' }],
          },
        ],
      };
    },
    expectedAnchorsInOrder: [
      'Élodie Müller',
      'Zürich, Switzerland',
      'São Paulo',
      'C++',
      'C\\#',
      '.NET',
      'Résumé-Checker',
      'Łukasz',
    ],
    forbiddenSubstrings: ['\\begin{tabular}', '\\begin{multicols}'],
  },
];

/**
 * Option-extreme and dense long-content stress scenarios added in RF-274
 * (kept separate from `MATRIX_SCENARIOS` so RF-266 golden hashes stay unchanged).
 */
export const OPTION_EXTREME_SCENARIOS: readonly MatrixScenario[] = [
  {
    name: 'extreme-10pt-12mm-compact-a4-dense',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Dense Extreme A4');
      return {
        ...base,
        layout: {
          ...base.layout,
          pageSize: 'A4',
          fontSizePt: 10,
          marginMm: 12,
          spacing: 'compact',
        },
        contact: {
          fullName: 'Jordan Extreme Compact',
          email: 'jordan.extreme@example.invalid',
          phone: '+1 (555) 010-9999',
          location: 'San Francisco, CA',
          links: [{ id: createId(), label: 'GitHub', url: 'https://example.invalid/jextreme' }],
        },
        summary:
          'Staff infrastructure architect specializing in deterministic local-first document pipelines, high-density typography, and zero-telemetry WebAssembly runtimes.',
        experience: [
          {
            ...createEmptyExperienceEntry(),
            role: 'Principal Distributed Systems & Compiler Infrastructure Architect',
            company: 'International Synthetic Computing Systems Inc.',
            location: 'San Francisco, CA',
            start: { year: 2021, month: 4 },
            current: true,
            bullets: [
              {
                id: createId(),
                text: 'Delivered deterministic offline PDF generation across seven single-column templates without shrinking or clipping text.',
              },
            ],
          },
        ],
        skills: [
          {
            ...createEmptySkillCategory(),
            label: 'Core Stack',
            items: Array.from({ length: 24 }, (_, idx) => ({
              id: createId(),
              text: `TechStack${idx + 1}`,
            })),
          },
        ],
      };
    },
    expectedAnchorsInOrder: [
      'Jordan Extreme Compact',
      'Summary',
      'Experience',
      'Principal Distributed Systems',
      'Apr 2021 -- Present',
      'Skills',
      'TechStack1',
      'TechStack24',
    ],
    forbiddenSubstrings: ['\\scalebox', '\\resizebox', '\\begin{tabular}', '\\begin{multicols}'],
  },
  {
    name: 'extreme-12pt-25mm-relaxed-letter',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Relaxed Extreme Letter');
      return {
        ...base,
        layout: {
          ...base.layout,
          pageSize: 'Letter',
          fontSizePt: 12,
          marginMm: 25,
          spacing: 'relaxed',
        },
        contact: {
          fullName: 'Taylor Relaxed Letter',
          email: 'taylor.letter@example.invalid',
          location: 'Boston, MA',
          links: [],
        },
        summary:
          'Research and systems leader focused on reliable typography at 12 pt and 25 mm margins.',
        experience: [
          {
            ...createEmptyExperienceEntry(),
            role: 'Director of Platform Engineering',
            company: 'Meridian Analytics',
            start: { year: 2019, month: 6 },
            end: { year: 2025, month: 12 },
            bullets: [
              {
                id: createId(),
                text: 'Maintained strict top-to-bottom PDF reading order across wide margins and relaxed line spacing.',
              },
            ],
          },
        ],
        education: [
          {
            ...createEmptyEducationEntry(),
            institution: 'Massachusetts Institute of Synthetic Engineering',
            qualification: 'M.Sc.',
            field: 'Computer Science',
            start: { year: 2015 },
            end: { year: 2017 },
            grade: '4.0 / 4.0',
          },
        ],
        projects: [
          {
            ...createEmptyProjectEntry(),
            title: 'Offline TeX Workbench',
            description: 'Browser-local PDF compiler and ATS readability validator.',
            technologies: [
              { id: createId(), text: 'TypeScript' },
              { id: createId(), text: 'WebAssembly' },
            ],
            links: [{ id: createId(), label: 'Repo', url: 'https://example.invalid/workbench' }],
            bullets: [{ id: createId(), text: 'Zero network calls after initial cache.' }],
          },
        ],
      };
    },
    expectedAnchorsInOrder: [
      'Taylor Relaxed Letter',
      'Summary',
      'Experience',
      'Director of Platform Engineering',
      'Jun 2019 -- Dec 2025',
      'Education',
      '4.0 / 4.0',
      'Projects',
      'Offline TeX Workbench',
    ],
    forbiddenSubstrings: ['\\scalebox', '\\resizebox', '\\begin{tabular}', '\\begin{multicols}'],
  },
  {
    name: 'extreme-10.5pt-18mm-normal-letter',
    buildDocument: () => {
      const base = createEmptyResumeDocument('Normal 10.5pt Letter');
      return {
        ...base,
        layout: {
          ...base.layout,
          pageSize: 'Letter',
          fontSizePt: 10.5,
          marginMm: 18,
          spacing: 'normal',
        },
        contact: {
          fullName: 'Casey Fractional Size',
          email: 'casey@example.invalid',
          links: [],
        },
        summary:
          'Verifies fractional 10.5 pt typography on US Letter across every registered template.',
        experience: [
          {
            ...createEmptyExperienceEntry(),
            role: 'Senior Engineer',
            company: 'Cascade Tooling',
            start: { year: 2022 },
            current: true,
            bullets: [{ id: createId(), text: 'Built automated cross-template stress suites.' }],
          },
        ],
      };
    },
    expectedAnchorsInOrder: [
      'Casey Fractional Size',
      'Summary',
      'Experience',
      'Senior Engineer',
      '2022 -- Present',
    ],
    forbiddenSubstrings: ['\\scalebox', '\\resizebox', '\\begin{tabular}', '\\begin{multicols}'],
  },
];
