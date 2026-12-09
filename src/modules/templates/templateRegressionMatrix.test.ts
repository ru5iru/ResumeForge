import { describe, expect, it } from 'vitest';
import {
  createEmptyExperienceEntry,
  createEmptyProjectEntry,
  createEmptyResumeDocument,
  createEmptySkillCategory,
  createId,
} from '../core';
import type { ResumeDocument } from '../core';
import { BUILTIN_TEMPLATES } from './defaultRegistry';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';

interface MatrixScenario {
  readonly name: string;
  readonly buildDocument: () => ResumeDocument;
  readonly expectedAnchorsInOrder: readonly string[];
  readonly forbiddenSubstrings: readonly string[];
}

const MATRIX_SCENARIOS: readonly MatrixScenario[] = [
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

describe('Template regression matrix (RF-098): 4 templates × 4 scenarios', () => {
  for (const template of BUILTIN_TEMPLATES) {
    describe(`template: ${template.metadata.id}@${template.metadata.version}`, () => {
      for (const scenario of MATRIX_SCENARIOS) {
        it(`renders deterministically and preserves anchors for ${scenario.name}`, () => {
          const doc = scenario.buildDocument();
          const first = template.render(doc);
          const second = template.render(doc);

          // Determinism
          expect(first.source).toBe(second.source);

          // Valid LaTeX document boundaries & Unicode extraction setup
          expect(first.source).toContain('\\usepackage[T1]{fontenc}');
          expect(first.source).toContain('\\usepackage[utf8]{inputenc}');
          expect(first.source).toContain('\\pdfgentounicode=1');
          expect(first.source.match(/\\begin\{document\}/g)).toHaveLength(1);
          expect(first.source.match(/\\end\{document\}/g)).toHaveLength(1);
          expect(findForbiddenClipOrShrinkMacros(first.source)).toEqual([]);

          // Expected anchors in exact sequential reading order
          let lastIndex = -1;
          for (const anchor of scenario.expectedAnchorsInOrder) {
            const idx = first.source.indexOf(anchor, lastIndex + 1);
            expect(
              idx,
              `Template ${template.metadata.id} missing ordered anchor "${anchor}" in ${scenario.name}`,
            ).toBeGreaterThan(lastIndex);
            lastIndex = idx;
          }

          // Forbidden substrings absent
          for (const forbidden of scenario.forbiddenSubstrings) {
            expect(
              first.source,
              `Template ${template.metadata.id} emitted forbidden "${forbidden}" in ${scenario.name}`,
            ).not.toContain(forbidden);
          }
        });
      }
    });
  }
});
