import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDefaultLayoutSettings } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { getTemplateOptionsManifest } from '../templates/templateGalleryModel';
import { FormattingSettingsForm } from './FormattingSettingsForm';
import {
  countSectionSpacing,
  getSectionSpacingRange,
  layoutSettingsToFormValues,
  listSpacingSections,
  validateFormattingSettings,
  withOptionalLayoutKeysCleared,
} from './formattingSettingsModel';

const base = createDefaultLayoutSettings();

function withSection(sectionSpacing: Record<string, Record<string, string>>, layout = base) {
  return { ...layoutSettingsToFormValues(layout), sectionSpacing };
}

describe('per-section spacing in the formatting model (ADR-0012)', () => {
  it('stores nothing when every control is blank', () => {
    const result = validateFormattingSettings(
      base,
      withSection({ experience: { gapAbovePt: '' } }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect('sectionSpacing' in result.layout).toBe(false);
  });

  it('keeps only filled controls per section', () => {
    const result = validateFormattingSettings(
      base,
      withSection({
        experience: { gapAbovePt: '18', entryGapPt: '' },
        skills: { entryGapPt: '4' },
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.layout.sectionSpacing).toEqual({
        experience: { gapAbovePt: 18 },
        skills: { entryGapPt: 4 },
      });
    }
  });

  it('reports per-control errors for text, out of range and off-step values', () => {
    const result = validateFormattingSettings(
      base,
      withSection({
        experience: { gapAbovePt: '99', entryGapPt: 'abc' },
        skills: { gapAbovePt: '2.5' },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.sectionSpacing?.experience?.gapAbovePt).toBeDefined();
      expect(result.fieldErrors.sectionSpacing?.experience?.entryGapPt).toBeDefined();
      expect(result.fieldErrors.sectionSpacing?.skills?.gapAbovePt).toBeDefined();
    }
  });

  it('narrows the range with the template limits (Compact)', () => {
    const compact = getTemplateOptionsManifest('compact');
    expect(getSectionSpacingRange(compact, 'gapAbovePt').max).toBe(16);
    expect(getSectionSpacingRange(getTemplateOptionsManifest('classic'), 'gapAbovePt').max).toBe(
      40,
    );
    const layout = { ...base, templateId: 'compact' as const, spacing: 'compact' as const };
    expect(
      validateFormattingSettings(layout, withSection({ experience: { gapAbovePt: '20' } }, layout))
        .ok,
    ).toBe(false);
  });

  it('round-trips through the repository and clears with an explicit undefined', async () => {
    const created = await resumeRepository.create({ title: 'Section spacing' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const validated = validateFormattingSettings(
      created.value.layout,
      withSection({ experience: { gapAbovePt: '18' } }, created.value.layout),
    );
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      layout: validated.layout,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok && reloaded.value.layout.sectionSpacing).toEqual({
      experience: { gapAbovePt: 18 },
    });
    expect(
      layoutSettingsToFormValues(saved.value.layout).sectionSpacing?.experience?.gapAbovePt,
    ).toBe('18');

    const cleared = await resumeRepository.update(saved.value.id, saved.value.revision, {
      layout: withOptionalLayoutKeysCleared(saved.value.layout, {
        ...saved.value.layout,
        sectionSpacing: undefined,
      }),
    });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) expect(cleared.value.layout.sectionSpacing).toBeUndefined();
  });

  it('counts customised controls and lists visible sections', async () => {
    expect(
      countSectionSpacing({
        experience: { gapAbovePt: '1', entryGapPt: '' },
        skills: { entryGapPt: '3' },
      }),
    ).toBe(2);
    const created = await resumeRepository.create({ title: 'Sections list' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const sections = listSpacingSections(created.value);
    expect(Array.isArray(sections)).toBe(true);
  });

  it('renders the disclosure with one labelled group per section', async () => {
    const created = await resumeRepository.create({ title: 'Form markup' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const html = renderToStaticMarkup(
      <FormattingSettingsForm
        layout={{ ...created.value.layout, sectionSpacing: { experience: { gapAbovePt: 18 } } }}
        saving={false}
        sections={[{ key: 'experience', label: 'Experience' }]}
        onSaveLayout={() => undefined}
      />,
    );
    expect(html).toContain('data-slot="section-spacing-customizer"');
    expect(html).toContain('Experience: Space above (pt)');
    expect(html).toContain('1 custom');
  });
});
