import {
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
