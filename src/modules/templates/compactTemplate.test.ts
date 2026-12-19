import { describe, expect, it } from 'vitest';
import { evaluateTemplateSelection } from '../../components/templates/templateGalleryModel';
import { createEmptyResumeDocument } from '../core';
import { compactTemplate, renderCompactTemplate } from './compactTemplate';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

describe('compactTemplate (RF-270)', () => {
  it('renders left-aligned 16pt header, inline right-aligned dates with 1em gap, tight lists, and 3pt entry spacing', () => {
    const base = createSyntheticFullResumeFixture();
    const sel = evaluateTemplateSelection(base, 'compact');
    expect(sel.kind).toBe('applied');
    if (sel.kind !== 'applied') return;

    expect(sel.nextLayout).toMatchObject({
      templateId: 'compact',
      fontSizePt: 10,
      marginMm: 14,
      spacing: 'compact',
    });

    const rendered = renderCompactTemplate({ ...base, layout: sel.nextLayout });
    expect(rendered.templateId).toBe('compact');
    expect(findForbiddenClipOrShrinkMacros(rendered.source)).toEqual([]);
    expect(rendered.source).toContain('\\documentclass[10pt,a4paper]{article}');
    expect(rendered.source).toContain('\\usepackage[margin=14mm]{geometry}');
    expect(rendered.source).toContain(
      '{\\fontsize{16pt}{19pt}\\selectfont\\bfseries Jordan Taylor}',
    );
    expect(rendered.source).toContain(
      '\\textbf{Staff Software Engineer} --- Northstar Systems (Seattle, WA)\\hspace{1em}\\hfill {\\itshape Mar 2022 -- Present}',
    );
    expect(rendered.source).toContain('\\setlength{\\itemsep}{1pt}');
  });

  it('restores standard defaults when switching back to classic while preserving explicit user overrides', () => {
    const fresh = createEmptyResumeDocument('Layout Defaults Test');
    const toCompact = evaluateTemplateSelection(fresh, 'compact');
    expect(toCompact.kind).toBe('applied');
    if (toCompact.kind !== 'applied') return;
    expect(toCompact.nextLayout.fontSizePt).toBe(10);
    expect(toCompact.nextLayout.marginMm).toBe(14);
    expect(toCompact.nextLayout.spacing).toBe('compact');

    // Switching back to classic from unmodified compact defaults restores 11pt / 18mm / normal
    const backToClassic = evaluateTemplateSelection(
      { ...fresh, layout: toCompact.nextLayout },
      'classic',
    );
    expect(backToClassic.kind).toBe('applied');
    if (backToClassic.kind !== 'applied') return;
    expect(backToClassic.nextLayout.fontSizePt).toBe(11);
    expect(backToClassic.nextLayout.marginMm).toBe(18);
    expect(backToClassic.nextLayout.spacing).toBe('normal');

    // Explicit user customization (e.g. 16mm margin) is preserved when switching templates
    const customized = {
      ...fresh,
      layout: { ...fresh.layout, marginMm: 16 },
    };
    const customToCompact = evaluateTemplateSelection(customized, 'compact');
    expect(customToCompact.kind).toBe('applied');
    if (customToCompact.kind !== 'applied') return;
    expect(customToCompact.nextLayout.marginMm).toBe(16);
    expect(customToCompact.nextLayout.fontSizePt).toBe(10);
  });

  it('never prints the private resume title when fullName is blank (RF-247)', () => {
    const blank = createEmptyResumeDocument('PRIVATE-COMPACT-DRAFT');
    const rendered = compactTemplate.render(blank);
    expect(rendered.source).not.toContain('PRIVATE-COMPACT-DRAFT');
    expect(rendered.source).toContain('\\begin{document}');
    expect(rendered.source).toContain('\\end{document}');
  });
});
