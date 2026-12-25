import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, TEMPLATE_IDS } from '../core';
import type { ResumeDocument, SpacingOverrides } from '../core';
import { renderLatexBulletList } from './bulletRenderer';
import { defaultTemplateRegistry } from './defaultRegistry';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { formatSpacingNumber, sectionGapLatex } from './spacingOverrides';
import { MATRIX_SCENARIOS } from './templateMatrixScenarios';

function render(doc: ResumeDocument): string {
  const result = defaultTemplateRegistry.render(doc);
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value.source;
}

function withOverrides(doc: ResumeDocument, overrides: SpacingOverrides | undefined) {
  return {
    ...doc,
    layout: { ...doc.layout, ...(overrides ? { spacingOverrides: overrides } : {}) },
  };
}

const ALL: SpacingOverrides = {
  lineSpread: 1.25,
  paragraphGapPt: 7,
  sectionGapPt: 19,
  entryGapPt: 13,
  bulletGapPt: 2.5,
};

describe('formatSpacingNumber', () => {
  it('prints short deterministic numbers', () => {
    expect(formatSpacingNumber(7)).toBe('7');
    expect(formatSpacingNumber(2.5)).toBe('2.5');
    expect(formatSpacingNumber(1.05)).toBe('1.05');
    expect(formatSpacingNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatSpacingNumber(0)).toBe('0');
  });
});

describe('preamble and entry spacing overrides', () => {
  const base = createEmptyResumeDocument('Spacing').layout;

  it('keeps the preset values when no override is set', () => {
    const lines = buildBoundedLatexPreamble({ ...base, spacing: 'relaxed' }).join('\n');
    expect(lines).toContain('\\setlength{\\parskip}{6pt}');
    expect(lines).toContain('\\linespread{1.15}');
    expect(getBoundedEntrySpacing('compact')).toBe('\\smallskip');
    expect(getBoundedEntrySpacing('normal')).toBe('\\medskip');
    expect(getBoundedEntrySpacing('relaxed')).toBe('\\bigskip');
  });

  it('applies line spread, paragraph gap and entry gap overrides over the preset', () => {
    const lines = buildBoundedLatexPreamble({ ...base, spacingOverrides: ALL }).join('\n');
    expect(lines).toContain('\\setlength{\\parskip}{7pt}');
    expect(lines).toContain('\\linespread{1.25}');
    expect(getBoundedEntrySpacing('normal', ALL)).toBe('\\vspace{13pt}');
  });

  it('overrides only the fields that are set and falls back for the rest', () => {
    const lines = buildBoundedLatexPreamble({
      ...base,
      spacing: 'compact',
      spacingOverrides: { lineSpread: 1.1 },
    }).join('\n');
    expect(lines).toContain('\\linespread{1.1}');
    expect(lines).toContain('\\setlength{\\parskip}{2pt}');
  });

  it('rejects an invalid override before any LaTeX is produced', () => {
    expect(() =>
      buildBoundedLatexPreamble({
        ...base,
        spacingOverrides: { sectionGapPt: '1pt}\\write18{id}' } as unknown as SpacingOverrides,
      }),
    ).toThrow();
  });
});

describe('sectionGapLatex and bullet gap', () => {
  it('returns the template default without an override and a vspace with one', () => {
    expect(sectionGapLatex({}, '\\vspace{0.6em}', 'skills')).toBe('\\vspace{0.6em}');
    expect(
      sectionGapLatex({ spacingOverrides: { sectionGapPt: 12 } }, '\\vspace{0.6em}', 'skills'),
    ).toBe('\\vspace{12pt}');
    expect(
      sectionGapLatex({ spacingOverrides: { sectionGapPt: 0 } }, '\\vspace{0.6em}', 'skills'),
    ).toBe('\\vspace{0pt}');
  });

  it('sets itemsep after \\begin{itemize} for plain and tight lists only when asked', () => {
    expect(renderLatexBulletList(['a'])).toBe('\\begin{itemize}\n  \\item a\n\\end{itemize}');
    const plain = renderLatexBulletList(['a'], { itemGapPt: 3 });
    expect(plain).toContain('\\begin{itemize}\\setlength{\\itemsep}{3pt}');
    expect(plain.endsWith('\\end{itemize}}')).toBe(true);
    const tight = renderLatexBulletList(['a'], { tight: true, itemGapPt: 0.5 });
    expect(tight).toContain('\\setlength{\\itemsep}{0.5pt}');
    expect(renderLatexBulletList(['a'], { tight: true })).toContain('\\setlength{\\itemsep}{1pt}');
  });
});

describe('every template honours the overrides', () => {
  for (const scenario of MATRIX_SCENARIOS) {
    for (const templateId of TEMPLATE_IDS) {
      it(`${templateId}: ${scenario.name} is unchanged without overrides and changes with them`, () => {
        const built = scenario.buildDocument();
        const doc = { ...built, layout: { ...built.layout, templateId } };
        const plain = render(doc);
        expect(render(withOverrides(doc, undefined))).toBe(plain);
        expect(render(withOverrides(doc, {}))).toBe(plain);

        const custom = render(withOverrides(doc, ALL));
        expect(custom).not.toBe(plain);
        expect(custom).toContain('\\linespread{1.25}');
        expect(custom).toContain('\\setlength{\\parskip}{7pt}');
        expect(custom).toContain('\\vspace{19pt}');
        for (const forbidden of scenario.forbiddenSubstrings) {
          expect(custom).not.toContain(forbidden);
        }
        // The source is still the same document: anchors keep their order.
        // (Two-column templates keep their order per column; here every anchor must be present.)
        const singleColumn =
          defaultTemplateRegistry.list().find((m) => m.id === templateId)?.singleColumn ?? true;
        let last = -1;
        for (const anchor of scenario.expectedAnchorsInOrder) {
          const at = custom.indexOf(anchor, singleColumn ? last + 1 : 0);
          expect(at, `${anchor} missing or reordered`).toBeGreaterThan(singleColumn ? last : -1);
          last = at;
        }
      });
    }
  }
});
