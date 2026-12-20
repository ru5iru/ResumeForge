import { describe, expect, it } from 'vitest';
import {
  createEmptyEducationEntry,
  createEmptyExperienceEntry,
  createEmptyProjectEntry,
  createEmptyResumeDocument,
  createId,
} from '../core';
import {
  renderEducationBody,
  renderExperienceBody,
  renderProjectsBody,
  renderStandardSectionBody,
} from './sharedBodyRenderer';

describe('sharedBodyRenderer opt-in layout hooks (RF-269)', () => {
  it('inlineDates places dates right-aligned with \\hspace{1em}\\hfill on Experience and Education while keeping default output unchanged', () => {
    const base = createEmptyResumeDocument('Inline Dates Fixture');
    const doc = {
      ...base,
      experience: [
        {
          ...createEmptyExperienceEntry(),
          role: 'Staff Engineer',
          company: 'Northstar & Co',
          location: 'Seattle, WA',
          start: { year: 2022, month: 1 },
          current: true,
          bullets: [{ id: createId(), text: 'Shipped local-first compiler.' }],
        },
        {
          ...createEmptyExperienceEntry(),
          role: 'No-Date Advisor',
          company: 'Advisory Group',
          bullets: [],
        },
      ],
      education: [
        {
          ...createEmptyEducationEntry(),
          institution: 'State University',
          qualification: 'B.Sc.',
          field: 'Computer Science',
          start: { year: 2016 },
          end: { year: 2020 },
          grade: '3.9 / 4.0',
        },
      ],
    };

    // Default (inlineDates omitted) uses multi-line italic meta row
    const defaultExp = renderExperienceBody(doc);
    expect(defaultExp).not.toContain('\\hfill');
    expect(defaultExp).toContain('\\textit{Jan 2022 -- Present | Seattle, WA}');

    // Opt-in inlineDates=true uses \hspace{1em}{\itshape ...} (no \hfill column-split gap)
    const inlineExp = renderExperienceBody(doc, { inlineDates: true });
    expect(inlineExp).toContain(
      '\\textbf{Staff Engineer} --- Northstar \\& Co (Seattle, WA)\\hspace{1em}{\\itshape Jan 2022 -- Present}',
    );
    // Entry without dates omits \hspace{1em} cleanly
    expect(inlineExp).toContain('\\textbf{No-Date Advisor} --- Advisory Group');
    expect(inlineExp).not.toContain('\\hfill');
    expect(inlineExp.match(/\\hspace\{1em\}/g)).toHaveLength(1);

    const inlineEdu = renderEducationBody(doc, { inlineDates: true });
    expect(inlineEdu).toContain(
      '\\textbf{State University} --- B.Sc., Computer Science\\hspace{1em}{\\itshape 2016 -- 2020}',
    );
    expect(inlineEdu).toContain('\\textit{Grade: 3.9 / 4.0}');
  });

  it('tightLists propagates core \\setlength list overrides across experience, projects, and bullet sections', () => {
    const base = createEmptyResumeDocument('Tight Lists Fixture');
    const doc = {
      ...base,
      experience: [
        {
          ...createEmptyExperienceEntry(),
          role: 'Engineer',
          company: 'Acme',
          bullets: [{ id: createId(), text: 'Experience bullet' }],
        },
      ],
      projects: [
        {
          ...createEmptyProjectEntry(),
          title: 'ResumeForge',
          bullets: [{ id: createId(), text: 'Project bullet' }],
        },
      ],
      achievements: [{ id: createId(), text: 'Achievement bullet' }],
    };

    const expTight = renderExperienceBody(doc, { tightLists: true });
    const projTight = renderProjectsBody(doc, { tightLists: true });
    const achTight = renderStandardSectionBody(
      { key: 'achievements', heading: 'Achievements', escapedHeading: 'Achievements' },
      doc,
      { tightLists: true },
    );

    for (const latex of [expTight, projTight, achTight]) {
      expect(latex).toContain('\\setlength{\\itemsep}{1pt}');
      expect(latex).toContain('\\setlength{\\topsep}{1pt}');
      expect(latex).not.toContain('enumitem');
    }
  });

  it('typewriterTech renders escaped project Technologies lines in {\\small\\texttt{...}} when enabled', () => {
    const base = createEmptyResumeDocument('Typewriter Tech Fixture');
    const doc = {
      ...base,
      projects: [
        {
          ...createEmptyProjectEntry(),
          title: 'Compiler Workbench',
          technologies: [
            { id: createId(), text: 'TypeScript' },
            { id: createId(), text: 'C#' },
            { id: createId(), text: 'C++_20' },
          ],
          bullets: [],
        },
      ],
    };

    const defaultProj = renderProjectsBody(doc);
    expect(defaultProj).toContain('\\textit{Technologies: TypeScript, C\\#, C++\\_20}');
    expect(defaultProj).not.toContain('\\texttt');

    const ttProj = renderProjectsBody(doc, { typewriterTech: true });
    expect(ttProj).toContain('{\\small\\texttt{Technologies: TypeScript, C\\#, C++\\_20}}');
    expect(ttProj).not.toContain('\\textit{Technologies:');
  });
});
