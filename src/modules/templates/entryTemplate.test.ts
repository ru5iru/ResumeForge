import { describe, expect, it } from 'vitest';
import { evaluateTemplateSelection } from '../../components/templates/templateGalleryModel';
import { createEmptyResumeDocument, TEMPLATE_IDS } from '../core';
import { evaluatePageLengthGuidance } from '../validation/dateAndLengthRule';
import { entryTemplate, renderEntryTemplate } from './entryTemplate';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

describe('entryTemplate (RF-272)', () => {
  it('renders centred 18pt small-caps header, grade on education heading line, and 11pt/18mm/normal defaults', () => {
    const base = createSyntheticFullResumeFixture();
    const sel = evaluateTemplateSelection(base, 'entry');
    expect(sel.kind).toBe('applied');
    if (sel.kind !== 'applied') return;

    expect(sel.nextLayout).toMatchObject({
      templateId: 'entry',
      fontSizePt: 11,
      marginMm: 18,
      spacing: 'normal',
    });

    const rendered = renderEntryTemplate({ ...base, layout: sel.nextLayout });
    expect(rendered.templateId).toBe('entry');
    expect(findForbiddenClipOrShrinkMacros(rendered.source)).toEqual([]);
    expect(rendered.source).toContain('\\begin{center}');
    expect(rendered.source).toContain(
      '{\\fontsize{18pt}{21pt}\\selectfont\\scshape Jordan Taylor}',
    );
    expect(rendered.source).toContain(
      '\\textbf{B.Sc., Computer Science} --- Pacific Institute of Technology (Grade: 3.9 / 4.0)',
    );
    expect(rendered.source).toContain('\\textit{2016 -- 2020}');
    expect(rendered.source).not.toContain('2016 -- 2020 | Grade:');
  });

  it('triggers the 2-page length advisory on entry ONLY (all other templates pass at 2 pages)', () => {
    expect(entryTemplate.metadata.recommendedMaxPages).toBe(1);
    expect(evaluatePageLengthGuidance(1, 'entry').ruleResult.status).toBe('pass');
    expect(evaluatePageLengthGuidance(2, 'entry').ruleResult.status).toBe('warn');

    for (const id of TEMPLATE_IDS) {
      if (id === 'entry') continue;
      expect(
        evaluatePageLengthGuidance(2, id).ruleResult.status,
        `Template "${id}" should pass at 2 pages`,
      ).toBe('pass');
    }
  });

  it('never prints private resume title when fullName is blank (RF-247)', () => {
    const blank = createEmptyResumeDocument('PRIVATE-ENTRY-DRAFT');
    const rendered = entryTemplate.render(blank);
    expect(rendered.source).not.toContain('PRIVATE-ENTRY-DRAFT');
    expect(rendered.source).toContain('\\begin{document}');
    expect(rendered.source).toContain('\\end{document}');
  });
});
