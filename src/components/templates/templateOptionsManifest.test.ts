import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, parseResumeDocument } from '../../modules/core';
import { BUILTIN_TEMPLATES } from '../../modules/templates';
import { validateFormattingSettings } from '../editor/formattingSettingsModel';
import { evaluateTemplateSelection, getTemplateOptionsManifest } from './templateGalleryModel';

describe('RF-276: template options manifest, clamping, and reset notices', () => {
  it('never leaves an invalid combination when switching between all 7x7 template pairs from extreme settings', () => {
    const extremes = [
      { fontSizePt: 12, marginMm: 25, spacing: 'relaxed' as const },
      { fontSizePt: 10, marginMm: 12, spacing: 'compact' as const },
    ];

    for (const extreme of extremes) {
      for (const source of BUILTIN_TEMPLATES) {
        const base = createEmptyResumeDocument('RF-276 Matrix');
        const doc = {
          ...base,
          layout: {
            ...base.layout,
            templateId: source.metadata.id,
            pageSize: 'Letter' as const,
            accent: 'navy' as const,
            ...extreme,
          },
        };

        for (const target of BUILTIN_TEMPLATES) {
          const outcome = evaluateTemplateSelection(doc, target.metadata.id);
          expect(outcome.kind).toBe('applied');
          if (outcome.kind !== 'applied') continue;

          const manifest = getTemplateOptionsManifest(target.metadata.id);
          expect(manifest.pageSizes).toContain(outcome.nextLayout.pageSize);
          expect(manifest.fontIds).toContain(outcome.nextLayout.fontId);
          expect(manifest.spacings).toContain(outcome.nextLayout.spacing);
          expect(manifest.accents).toContain(outcome.nextLayout.accent);
          expect(outcome.nextLayout.fontSizePt).toBeGreaterThanOrEqual(manifest.fontSizePt.min);
          expect(outcome.nextLayout.fontSizePt).toBeLessThanOrEqual(manifest.fontSizePt.max);
          expect(outcome.nextLayout.marginMm).toBeGreaterThanOrEqual(manifest.marginMm.min);
          expect(outcome.nextLayout.marginMm).toBeLessThanOrEqual(manifest.marginMm.max);
        }
      }
    }
  });

  it('keeps compatible options and names every clamped/reset option when switching Classic -> Compact', () => {
    const base = createEmptyResumeDocument('Switch Notice Test');
    const doc = {
      ...base,
      layout: {
        ...base.layout,
        templateId: 'classic' as const,
        pageSize: 'Letter' as const,
        accent: 'navy' as const,
        fontSizePt: 12,
        marginMm: 25,
        spacing: 'relaxed' as const,
      },
    };

    const outcome = evaluateTemplateSelection(doc, 'compact');
    expect(outcome.kind).toBe('applied');
    if (outcome.kind !== 'applied') return;

    expect(outcome.nextLayout.pageSize).toBe('Letter');
    expect(outcome.nextLayout.accent).toBe('navy');
    expect(outcome.nextLayout.fontSizePt).toBe(11);
    expect(outcome.nextLayout.marginMm).toBe(20);
    expect(outcome.nextLayout.spacing).toBe('compact');
    expect(outcome.resetNotice).toContain('Compact');
    expect(outcome.resetNotice).toContain('Font size');
    expect(outcome.resetNotice).toContain('Margins');
    expect(outcome.resetNotice).toContain('Spacing');
  });

  it('rejects unsupported template-specific bounds in validateFormattingSettings', () => {
    const base = createEmptyResumeDocument('Compact Validation').layout;
    const compactLayout = { ...base, templateId: 'compact' as const };

    const invalid = validateFormattingSettings(compactLayout, {
      pageSize: 'A4',
      fontId: 'lmodern',
      fontSizePt: '12',
      marginMm: '24',
      spacing: 'relaxed',
      accent: 'none',
    });

    expect(invalid.ok).toBe(false);
    if (invalid.ok) return;
    expect(invalid.fieldErrors.fontSizePt).toContain('10 and 11 pt');
    expect(invalid.fieldErrors.marginMm).toContain('12 and 20 mm');
    expect(invalid.fieldErrors.spacing).toContain('compact, normal');
  });

  it('loads stored documents from before RF-276 unchanged', () => {
    const legacy = createEmptyResumeDocument('Legacy Stored Doc');
    const parsed = parseResumeDocument({
      ...legacy,
      layout: {
        ...legacy.layout,
        templateId: 'compact',
        fontSizePt: 12,
        marginMm: 25,
        spacing: 'relaxed',
      },
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.layout.fontSizePt).toBe(12);
    expect(parsed.value.layout.marginMm).toBe(25);
    expect(parsed.value.layout.spacing).toBe('relaxed');
  });
});

describe('RF-304: custom spacing survives template switches within template limits', () => {
  const extremeOverrides = {
    lineSpread: 1.4,
    paragraphGapPt: 12,
    sectionGapPt: 28,
    entryGapPt: 20,
    bulletGapPt: 6,
  };

  it('keeps overrides unchanged on templates with the full range', () => {
    const base = createEmptyResumeDocument('RF-304');
    const doc = { ...base, layout: { ...base.layout, spacingOverrides: extremeOverrides } };
    const outcome = evaluateTemplateSelection(doc, 'modern');
    expect(outcome.kind).toBe('applied');
    if (outcome.kind === 'applied') {
      expect(outcome.nextLayout.spacingOverrides).toEqual(extremeOverrides);
    }
  });

  it('clamps overrides to the Compact limits and says so in the notice', () => {
    const base = createEmptyResumeDocument('RF-304');
    const doc = { ...base, layout: { ...base.layout, spacingOverrides: extremeOverrides } };
    const outcome = evaluateTemplateSelection(doc, 'compact');
    expect(outcome.kind).toBe('applied');
    if (outcome.kind !== 'applied') return;
    expect(outcome.nextLayout.spacingOverrides).toEqual({
      lineSpread: 1.15,
      paragraphGapPt: 12,
      sectionGapPt: 16,
      entryGapPt: 12,
      bulletGapPt: 3,
    });
    expect(outcome.resetNotice).toContain('Custom spacing sectionGapPt (28 → 16)');
  });

  it('does not add a spacingOverrides field to documents that never had one', () => {
    const doc = createEmptyResumeDocument('RF-304');
    const outcome = evaluateTemplateSelection(doc, 'compact');
    expect(outcome.kind).toBe('applied');
    if (outcome.kind === 'applied') expect('spacingOverrides' in outcome.nextLayout).toBe(false);
  });

  it('clamps per-section spacing to the Compact limits (ADR-0012)', () => {
    const base = createEmptyResumeDocument('RF-321');
    const doc = {
      ...base,
      layout: {
        ...base.layout,
        sectionSpacing: {
          experience: { gapAbovePt: 40, entryGapPt: 2 },
          skills: { entryGapPt: 20 },
        },
      },
    };
    const outcome = evaluateTemplateSelection(doc, 'compact');
    expect(outcome.kind).toBe('applied');
    if (outcome.kind !== 'applied') return;
    expect(outcome.nextLayout.sectionSpacing).toEqual({
      experience: { gapAbovePt: 16, entryGapPt: 2 },
      skills: { entryGapPt: 12 },
    });
    expect(outcome.resetNotice).toContain('Custom spacing by section');
    const plain = evaluateTemplateSelection(base, 'compact');
    if (plain.kind === 'applied') expect('sectionSpacing' in plain.nextLayout).toBe(false);
  });
});
