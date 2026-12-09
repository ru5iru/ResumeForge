import { describe, expect, it } from 'vitest';
import { professionalTemplate } from './professionalTemplate';
import { createSyntheticFullResumeFixture, EXPECTED_FIXTURE_ANCHORS } from './templateTestFixture';

describe('professionalTemplate (RF-093)', () => {
  it('maintains extraction parity and strictly respects user-controlled sectionOrder', () => {
    const fixture = createSyntheticFullResumeFixture();
    const rendered = professionalTemplate.render(fixture);

    expect(rendered.templateId).toBe('professional');
    expect(rendered.templateVersion).toBe('1.0.0');
    expect(rendered.source).toContain('\\scshape');
    expect(rendered.source).not.toContain('\\begin{tabular}');
    expect(rendered.source).not.toContain('\\begin{multicols}');

    let lastIndex = -1;
    for (const anchor of EXPECTED_FIXTURE_ANCHORS) {
      const idx = rendered.source.indexOf(anchor, lastIndex + 1);
      expect(idx, `Missing anchor in Professional: ${anchor}`).toBeGreaterThan(lastIndex);
      lastIndex = idx;
    }

    // Reorder sections: place skills before experience -> template must honor user order
    const reordered = {
      ...fixture,
      sectionOrder: ['skills' as const, ...fixture.sectionOrder.filter((key) => key !== 'skills')],
    };
    const reorderedRendered = professionalTemplate.render(reordered);
    const idxSkills = reorderedRendered.source.indexOf('{\\large\\bfseries\\scshape Skills}');
    const idxExperience = reorderedRendered.source.indexOf(
      '{\\large\\bfseries\\scshape Experience}',
    );
    expect(idxSkills).toBeGreaterThan(-1);
    expect(idxExperience).toBeGreaterThan(-1);
    expect(idxSkills).toBeLessThan(idxExperience);
  });
});
