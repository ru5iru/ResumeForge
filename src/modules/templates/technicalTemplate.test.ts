import { describe, expect, it } from 'vitest';
import { evaluateTemplateSelection } from '../../components/templates/templateGalleryModel';
import { createEmptyResumeDocument, createEmptySkillCategory, createId } from '../core';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import { renderTechnicalTemplate, technicalTemplate } from './technicalTemplate';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

describe('technicalTemplate (RF-271)', () => {
  it('applies 10.5pt/16mm/normal defaults, renders bold sans headings, typewriter tech lines, and visible link URLs', () => {
    const base = createSyntheticFullResumeFixture();
    const sel = evaluateTemplateSelection(base, 'technical');
    expect(sel.kind).toBe('applied');
    if (sel.kind !== 'applied') return;

    expect(sel.nextLayout).toMatchObject({
      templateId: 'technical',
      fontSizePt: 10.5,
      marginMm: 16,
      spacing: 'normal',
    });

    const rendered = renderTechnicalTemplate({ ...base, layout: sel.nextLayout });
    expect(rendered.templateId).toBe('technical');
    expect(findForbiddenClipOrShrinkMacros(rendered.source)).toEqual([]);
    expect(rendered.source).toContain('\\renewcommand{\\familydefault}{\\sfdefault}');
    expect(rendered.source).toContain('\\usepackage[margin=16mm]{geometry}');
    expect(rendered.source).toContain('\\fontsize{10.5pt}{12.6pt}\\selectfont');
    expect(rendered.source).toContain(
      'Portfolio: \\href{https://example.invalid/jordan}{https://example.invalid/jordan}',
    );
    expect(rendered.source).toContain(
      'Source: \\href{https://example.invalid/resumeforge}{https://example.invalid/resumeforge}',
    );
    expect(rendered.source).toContain('{\\small\\texttt{Technologies: TypeScript}}');
  });

  it('wraps a 40-item skills category cleanly in plain text without tables or shrinking macros', () => {
    const base = createEmptyResumeDocument('40-Skill Technical Fixture');
    const items = Array.from({ length: 40 }, (_, i) => ({
      id: createId(),
      text: `SkillItem${i + 1}`,
    }));
    const doc = {
      ...base,
      contact: { fullName: 'Ada Lovelace', links: [] },
      skills: [{ ...createEmptySkillCategory(), label: 'Core Stack', items }],
      projects: [],
    };

    const rendered = technicalTemplate.render(doc);
    expect(rendered.source).toContain('\\textbf{Core Stack:} SkillItem1, SkillItem2,');
    expect(rendered.source).toContain('SkillItem40');
    expect(rendered.source).not.toContain('\\begin{tabular}');
    expect(findForbiddenClipOrShrinkMacros(rendered.source)).toEqual([]);
    // Empty Projects section leaves no stray heading
    expect(rendered.source).not.toContain('Projects');
  });

  it('omits empty Projects section completely and never prints private resume title when fullName is blank', () => {
    const blank = createEmptyResumeDocument('PRIVATE-TECHNICAL-DRAFT');
    const rendered = technicalTemplate.render(blank);
    expect(rendered.source).not.toContain('PRIVATE-TECHNICAL-DRAFT');
    expect(rendered.source).not.toContain('Projects');
    expect(rendered.source).toContain('\\begin{document}');
    expect(rendered.source).toContain('\\end{document}');
  });
});
