import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDefaultLayoutSettings } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { FormattingSettingsForm } from './FormattingSettingsForm';
import {
  countSpacingOverrides,
  getSpacingOverrideRange,
  layoutSettingsToFormValues,
  restoreDefaultFormattingSettings,
  validateFormattingSettings,
} from './formattingSettingsModel';
import { getTemplateOptionsManifest } from '../templates/templateGalleryModel';

const base = createDefaultLayoutSettings();

function values(overrides: Record<string, string>, layout = base) {
  return { ...layoutSettingsToFormValues(layout), spacingOverrides: overrides };
}

describe('spacing overrides in the formatting model (ADR-0009)', () => {
  it('omits blank controls so the stored layout gets no spacingOverrides field', () => {
    const result = validateFormattingSettings(base, values({ lineSpread: '', sectionGapPt: '  ' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect('spacingOverrides' in result.layout).toBe(false);
  });

  it('keeps only the controls that were filled in', () => {
    const result = validateFormattingSettings(base, values({ sectionGapPt: '14', entryGapPt: '' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.layout.spacingOverrides).toEqual({ sectionGapPt: 14 });
  });

  it('reports a per-control error for text, out-of-range and off-step values', () => {
    const result = validateFormattingSettings(
      base,
      values({ lineSpread: 'abc', sectionGapPt: '99', bulletGapPt: '2.25' }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.spacingOverrides?.lineSpread).toMatch(/number between 0.9 and 1.4/);
      expect(result.fieldErrors.spacingOverrides?.sectionGapPt).toBeDefined();
      expect(result.fieldErrors.spacingOverrides?.bulletGapPt).toBeDefined();
    }
  });

  it('applies the template limits: Compact is tighter than the global range', () => {
    const compact = { ...base, templateId: 'compact' as const, spacing: 'compact' as const };
    const range = getSpacingOverrideRange(getTemplateOptionsManifest('compact'), 'sectionGapPt');
    expect(range.max).toBe(16);
    expect(validateFormattingSettings(compact, values({ sectionGapPt: '20' }, compact)).ok).toBe(
      false,
    );
    expect(validateFormattingSettings(compact, values({ sectionGapPt: '16' }, compact)).ok).toBe(
      true,
    );
    expect(getSpacingOverrideRange(getTemplateOptionsManifest('classic'), 'sectionGapPt').max).toBe(
      28,
    );
  });

  it('keeps stored overrides when the form values do not mention them', () => {
    const layout = { ...base, spacingOverrides: { entryGapPt: 9 } };
    const { spacingOverrides: _omit, ...without } = layoutSettingsToFormValues(layout);
    void _omit;
    const result = validateFormattingSettings(layout, without);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.layout.spacingOverrides).toEqual({ entryGapPt: 9 });
  });

  it('counts only non-blank values', () => {
    expect(countSpacingOverrides(undefined)).toBe(0);
    expect(countSpacingOverrides({ lineSpread: '1.1', entryGapPt: ' ' })).toBe(1);
  });
});

describe('FormattingSettingsForm spacing disclosure', () => {
  it('renders the Customize disclosure closed for a preset-only layout', () => {
    const html = renderToStaticMarkup(
      <FormattingSettingsForm layout={base} saving={false} onSaveLayout={() => undefined} />,
    );
    expect(html).toContain('data-slot="spacing-customizer"');
    expect(html).toContain('Customize spacing');
    expect(html).toContain('preset: normal');
    expect(html).not.toMatch(/<details[^>]*data-slot="spacing-customizer"[^>]* open/);
  });

  it('opens the disclosure and shows stored values when overrides exist', () => {
    const layout = { ...base, spacingOverrides: { sectionGapPt: 14, lineSpread: 1.2 } };
    const html = renderToStaticMarkup(
      <FormattingSettingsForm layout={layout} saving={false} onSaveLayout={() => undefined} />,
    );
    expect(html).toContain('2 custom');
    expect(html).toContain('value="14"');
    expect(html).toContain('value="1.2"');
    expect(html).toContain('Reset Space between sections (pt) to preset');
  });
});

const STORED = {
  lineSpread: 1.2,
  paragraphGapPt: 5,
  sectionGapPt: 14,
  entryGapPt: 9,
  bulletGapPt: 1.5,
} as const;

describe('clearing spacingOverrides through the shallow layout merge (ADR-0009)', () => {
  it('removes stored overrides only when the patch carries an explicit undefined', async () => {
    const ws = { resumes: resumeRepository };
    const created = await ws.resumes.create({ title: 'Clear Spacing' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const withCustom = await ws.resumes.update(created.value.id, created.value.revision, {
      layout: { spacingOverrides: STORED },
    });
    expect(withCustom.ok).toBe(true);
    if (!withCustom.ok) return;

    const omitted = await ws.resumes.update(created.value.id, withCustom.value.revision, {
      layout: { fontSizePt: 11 },
    });
    expect(omitted.ok && omitted.value.layout.spacingOverrides).toEqual(STORED);

    const cleared = await ws.resumes.update(
      created.value.id,
      omitted.ok ? omitted.value.revision : 0,
      {
        layout: restoreDefaultFormattingSettings(
          omitted.ok ? omitted.value.layout : created.value.layout,
        ),
      },
    );
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.value.layout.spacingOverrides).toBeUndefined();

    const reloaded = await ws.resumes.get(created.value.id);
    expect(reloaded.ok && reloaded.value.layout.spacingOverrides).toBeUndefined();
  });
});
