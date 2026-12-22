import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, TEMPLATE_IDS } from '../core';
import type { ResumeColors, ResumeDocument } from '../core';
import { applyHeadingColor, buildColorPreambleLines } from './colorPalette';
import { defaultTemplateRegistry } from './defaultRegistry';
import { buildBoundedLatexPreamble } from './layoutPreamble';
import { MATRIX_SCENARIOS } from './templateMatrixScenarios';

function render(doc: ResumeDocument): string {
  const result = defaultTemplateRegistry.render(doc);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value.source;
}

function withColors(doc: ResumeDocument, colors: ResumeColors | undefined): ResumeDocument {
  return { ...doc, layout: { ...doc.layout, ...(colors ? { colors } : {}) } };
}

describe('buildColorPreambleLines', () => {
  it('emits nothing without colours', () => {
    expect(buildColorPreambleLines(undefined)).toEqual([]);
    expect(buildColorPreambleLines({})).toEqual([]);
  });
  it('defines and activates only the chosen colours', () => {
    expect(buildColorPreambleLines({ background: '#FFFFFF', text: '#000000' })).toEqual([
      '\\usepackage{color}',
      '\\definecolor{rfbackground}{rgb}{1.000,1.000,1.000}',
      '\\definecolor{rftext}{rgb}{0.000,0.000,0.000}',
      '\\pagecolor{rfbackground}',
      '\\color{rftext}',
    ]);
    expect(buildColorPreambleLines({ heading: '#14365D' }, { colorPackageLoaded: true })).toEqual([
      '\\definecolor{rfheading}{rgb}{0.078,0.212,0.365}',
    ]);
  });
});

describe('applyHeadingColor', () => {
  it('wraps only when a heading colour is set', () => {
    expect(applyHeadingColor('Skills', undefined)).toBe('Skills');
    expect(applyHeadingColor('Skills', { text: '#000000' })).toBe('Skills');
    expect(applyHeadingColor('Skills', { heading: '#14365D' })).toBe(
      '\\textcolor{rfheading}{Skills}',
    );
  });
});

describe('rendering with colours', () => {
  const scenario = MATRIX_SCENARIOS[0]!;
  const colors: ResumeColors = { background: '#14213D', text: '#F5F5F5', heading: '#FFFFFF' };

  it.each(TEMPLATE_IDS)('%s: unchanged without colours, coloured with them', (templateId) => {
    const base: ResumeDocument = {
      ...scenario.buildDocument(),
      layout: { ...scenario.buildDocument().layout, templateId, accent: 'none' },
    };
    const plain = render(base);
    expect(plain).not.toContain('rfbackground');
    expect(plain).not.toContain('rfheading');
    expect(render(withColors(base, {}))).toBe(plain);

    const coloured = render(withColors(base, colors));
    expect(coloured).toContain('\\pagecolor{rfbackground}');
    expect(coloured).toContain('\\color{rftext}');
    expect(coloured).toContain('\\textcolor{rfheading}{');
    expect(coloured.match(/\\usepackage\{color\}/g)).toHaveLength(1);
  });

  it('loads the color package once when an accent is also set', () => {
    const doc = withColors(
      {
        ...createEmptyResumeDocument('t'),
        layout: { ...createEmptyResumeDocument('t').layout, accent: 'navy' },
      },
      { background: '#FAF7F0' },
    );
    const lines = buildBoundedLatexPreamble(doc.layout);
    expect(lines.filter((l) => l === '\\usepackage{color}')).toHaveLength(1);
  });
});
