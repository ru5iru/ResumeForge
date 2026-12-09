import { describe, expect, it } from 'vitest';
import {
  createCustomSection,
  createEmptyExperienceEntry,
  createEmptyResumeDocument,
  createId,
  toCustomSectionKey,
} from '../core';
import {
  renderLatexSections,
  resolveRenderableSections,
  STANDARD_SECTION_HEADINGS,
} from './sectionRenderer';

describe('sectionRenderer (RF-088)', () => {
  it('omits hidden and empty sections, applies sectionOrder, and emits standard headings', () => {
    const custom = createCustomSection('Patents & Awards #1', ['US-SYN-123456']);
    const customKey = toCustomSectionKey(custom.id);
    const emptyCustom = createCustomSection(
      'Empty Custom',
      [{ id: createId(), text: '   ' }].map((e) => e.text),
    );
    const emptyCustomKey = toCustomSectionKey(emptyCustom.id);

    const base = createEmptyResumeDocument('Section Renderer Test');
    const doc = {
      ...base,
      summary: 'Principal local-first engineer.',
      experience: [
        {
          ...createEmptyExperienceEntry(),
          company: 'Northstar Systems',
          role: 'Staff Engineer',
        },
      ],
      achievements: [{ id: createId(), text: 'Hidden achievement' }],
      languages: [{ id: createId(), text: '   ' }],
      customSections: [custom, emptyCustom],
      sectionOrder: [
        customKey,
        'experience' as const,
        'summary' as const,
        'achievements' as const,
        'languages' as const,
        'education' as const,
        'skills' as const,
        'projects' as const,
        'certifications' as const,
        'publications' as const,
        emptyCustomKey,
      ],
      hiddenSections: ['achievements' as const],
    };

    const resolved = resolveRenderableSections(doc);
    expect(resolved.map((s) => s.key)).toEqual([customKey, 'experience', 'summary']);
    expect(resolved.map((s) => s.heading)).toEqual([
      'Patents & Awards #1',
      STANDARD_SECTION_HEADINGS.experience,
      STANDARD_SECTION_HEADINGS.summary,
    ]);
    expect(resolved[0]?.escapedHeading).toBe('Patents \\& Awards \\#1');

    const latex = renderLatexSections(doc, (section) => `Body for ${section.key}`);
    expect(latex).toContain('\\section*{Patents \\& Awards \\#1}');
    expect(latex).toContain('\\section*{Experience}');
    expect(latex).toContain('\\section*{Summary}');
    expect(latex).not.toContain('Achievements');
    expect(latex).not.toContain('Languages');
    expect(latex).not.toContain('Education');
    expect(latex).not.toContain('Empty Custom');

    // Verify exact ordering in output
    const idxCustom = latex.indexOf('\\section*{Patents \\& Awards \\#1}');
    const idxExp = latex.indexOf('\\section*{Experience}');
    const idxSummary = latex.indexOf('\\section*{Summary}');
    expect(idxCustom).toBeLessThan(idxExp);
    expect(idxExp).toBeLessThan(idxSummary);
  });
});
