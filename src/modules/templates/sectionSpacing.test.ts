import { describe, expect, it } from 'vitest';
import {
  STANDARD_SECTION_KEYS,
  layoutSettingsSchema,
  sectionSpacingSchema,
  TEMPLATE_IDS,
} from '../core';
import type { LayoutSettings, ResumeDocument, SectionSpacing, SpacingOverrides } from '../core';
import { defaultTemplateRegistry } from './defaultRegistry';
import { entrySpacingFor, headingGapLatex, sectionGapLatex } from './spacingOverrides';
import { MATRIX_SCENARIOS } from './templateMatrixScenarios';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

function render(doc: ResumeDocument): string {
  const result = defaultTemplateRegistry.render(doc);
  if (!result.ok) throw new Error(result.error.message);
  return result.value.source;
}

function withLayout(doc: ResumeDocument, patch: Partial<LayoutSettings>, templateId?: string) {
  return {
    ...doc,
    layout: { ...doc.layout, ...(templateId ? { templateId } : {}), ...patch },
  } as ResumeDocument;
}

const base = createSyntheticFullResumeFixture();
const CUSTOM = 'custom:123e4567-e89b-12d3-a456-426614174000';

describe('sectionSpacing and headingGapPt schema (ADR-0012)', () => {
  it('accepts bounded whole-point values for standard and custom section keys', () => {
    const value: SectionSpacing = {
      experience: { gapAbovePt: 40, entryGapPt: 0 },
      [CUSTOM]: { gapAbovePt: 0 },
    };
    expect(sectionSpacingSchema.safeParse(value).success).toBe(true);
    expect(layoutSettingsSchema.safeParse({ sectionSpacing: value }).success).toBe(true);
  });

  it.each([
    [{ experience: { gapAbovePt: 41 } }],
    [{ experience: { gapAbovePt: -1 } }],
    [{ experience: { entryGapPt: 21 } }],
    [{ experience: { gapAbovePt: 2.5 } }],
    [{ experience: { gapAbovePt: '4pt}\\write18{id}' } }],
    [{ experience: { lineSpread: 1.1 } }],
    [{ 'not-a-section': { gapAbovePt: 4 } }],
    [{ 'custom:not-a-uuid': { gapAbovePt: 4 } }],
  ])('rejects %j', (value) => {
    expect(sectionSpacingSchema.safeParse(value).success).toBe(false);
  });

  it('caps the number of sections that carry their own spacing', () => {
    const many = Object.fromEntries(
      Array.from({ length: 21 }, (_, i) => [
        `custom:123e4567-e89b-12d3-a456-4266141740${String(i).padStart(2, '0')}`,
        { gapAbovePt: 1 },
      ]),
    );
    expect(sectionSpacingSchema.safeParse(many).success).toBe(false);
  });

  it('keeps its key pattern in step with the standard section keys', () => {
    for (const key of STANDARD_SECTION_KEYS) {
      expect(sectionSpacingSchema.safeParse({ [key]: { gapAbovePt: 1 } }).success).toBe(true);
    }
  });

  it('bounds the heading gap to 0..12 in whole points', () => {
    const ok = (headingGapPt: number) =>
      layoutSettingsSchema.safeParse({ spacingOverrides: { headingGapPt } }).success;
    expect(ok(0)).toBe(true);
    expect(ok(12)).toBe(true);
    expect(ok(13)).toBe(false);
    expect(ok(-1)).toBe(false);
    expect(ok(1.5)).toBe(false);
  });
});

describe('resolution order and rendering', () => {
  it('resolves section gap: own value, then global, then the template default', () => {
    const layout = {
      spacingOverrides: { sectionGapPt: 10 } as SpacingOverrides,
      sectionSpacing: { experience: { gapAbovePt: 3 } },
    };
    expect(sectionGapLatex(layout, '\\vspace{0.6em}', 'experience')).toBe('\\vspace{3pt}');
    expect(sectionGapLatex(layout, '\\vspace{0.6em}', 'skills')).toBe('\\vspace{10pt}');
    expect(sectionGapLatex({}, '\\vspace{0.6em}', 'skills')).toBe('\\vspace{0.6em}');
  });

  it('resolves entry gap per section and the heading gap only when set', () => {
    expect(
      entrySpacingFor({ sectionSpacing: { education: { entryGapPt: 9 } } }, 'education', 'X'),
    ).toBe('\\vspace{9pt}');
    expect(entrySpacingFor({}, 'education', 'X')).toBe('X');
    expect(headingGapLatex({})).toBe('');
    expect(headingGapLatex({ spacingOverrides: { headingGapPt: 0 } })).toBe('');
    expect(headingGapLatex({ spacingOverrides: { headingGapPt: 6 } })).toBe('\\vspace{6pt}');
  });

  it('renders byte-identical LaTeX with empty or absent new fields on every template and scenario', () => {
    for (const id of TEMPLATE_IDS) {
      for (const scenario of MATRIX_SCENARIOS) {
        const doc = withLayout(scenario.buildDocument(), {}, id);
        const absent = render(doc);
        expect(render(withLayout(doc, { sectionSpacing: {} }))).toBe(absent);
      }
    }
  });

  it('emits the per-section gaps and the heading gap, and nothing for other sections', () => {
    // Two experience entries, so an entry separator exists to be replaced.
    const twoEntries = { ...base, experience: [...base.experience, ...base.experience] };
    const doc = withLayout(
      twoEntries,
      {
        spacingOverrides: { headingGapPt: 5 },
        sectionSpacing: { experience: { gapAbovePt: 17, entryGapPt: 11 } },
      },
      'modern',
    );
    const source = render(doc);
    expect(source).toContain('\\vspace{17pt}');
    expect(source).toContain('\\vspace{11pt}');
    expect(source.match(/\\vspace\{5pt\}/g)?.length).toBeGreaterThan(1);
    const plain = render(withLayout(base, {}, 'modern'));
    expect(plain).not.toContain('\\vspace{17pt}');
    expect(plain).not.toContain('\\vspace{5pt}');
  });

  it('ignores a section key that is not in the document', () => {
    const doc = withLayout(base, { sectionSpacing: { [CUSTOM]: { gapAbovePt: 33 } } }, 'classic');
    expect(render(doc)).toBe(render(withLayout(base, {}, 'classic')));
  });

  it('adds the heading gap to every template except the Europass-style rows', () => {
    for (const id of TEMPLATE_IDS) {
      const gapDoc = withLayout(base, { spacingOverrides: { headingGapPt: 7 } }, id);
      const has = render(gapDoc).includes('\\vspace{7pt}');
      expect(has, id).toBe(id !== 'europassStyle');
    }
  });
});
