import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDefaultLayoutSettings } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { FormattingSettingsForm } from './FormattingSettingsForm';
import {
  restoreDefaultFormattingSettings,
  validateFormattingSettings,
} from './formattingSettingsModel';

describe('FormattingSettingsForm (RF-081)', () => {
  it('saves valid bounded formatting settings and safely restores defaults while preserving template metadata', async () => {
    const created = await resumeRepository.create({ title: 'Formatting Settings Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const customTemplateLayout = {
      ...created.value.layout,
      templateId: 'modern' as const,
      templateVersion: '1.2.0',
    };

    const validated = validateFormattingSettings(customTemplateLayout, {
      pageSize: 'Letter',
      fontId: 'charter',
      fontSizePt: '10.5',
      marginMm: '15',
      spacing: 'compact',
      accent: 'navy',
      language: 'en',
      dateStyle: 'mon-yyyy',
    });
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      layout: validated.layout,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    expect(reloaded.value.layout).toEqual({
      templateId: 'modern',
      templateVersion: '1.2.0',
      pageSize: 'Letter',
      fontId: 'charter',
      fontSizePt: 10.5,
      marginMm: 15,
      spacing: 'compact',
      accent: 'navy',
      language: 'en',
      dateStyle: 'mon-yyyy',
    });

    const restored = restoreDefaultFormattingSettings(reloaded.value.layout);
    expect(restored).toEqual({
      ...createDefaultLayoutSettings(),
      templateId: 'modern',
      templateVersion: '1.2.0',
    });
  });

  it('rejects out-of-bounds font size, margins, and unapproved page/font/spacing values', () => {
    const base = createDefaultLayoutSettings();

    const invalid = validateFormattingSettings(base, {
      pageSize: 'Tabloid',
      fontId: 'unapproved-font',
      fontSizePt: '8.3',
      marginMm: '40',
      spacing: 'ultra-wide',
      accent: 'neon-pink',
    });
    expect(invalid.ok).toBe(false);
    if (invalid.ok) return;

    expect(invalid.fieldErrors.pageSize).toBeTruthy();
    expect(invalid.fieldErrors.fontId).toBeTruthy();
    expect(invalid.fieldErrors.fontSizePt).toBeTruthy();
    expect(invalid.fieldErrors.marginMm).toBeTruthy();
    expect(invalid.fieldErrors.spacing).toBeTruthy();
    expect(invalid.fieldErrors.accent).toBeTruthy();

    const badStep = validateFormattingSettings(base, {
      pageSize: 'A4',
      fontId: 'lmodern',
      fontSizePt: '10.3',
      marginMm: '18',
      spacing: 'normal',
      accent: 'none',
    });
    expect(badStep.ok).toBe(false);
    if (!badStep.ok) {
      expect(badStep.fieldErrors.fontSizePt).toContain('0.5 pt');
    }
  });

  it('renders bounded formatting controls and Restore defaults button', () => {
    const html = renderToStaticMarkup(
      <FormattingSettingsForm
        layout={createDefaultLayoutSettings()}
        saving={false}
        onSaveLayout={() => {}}
      />,
    );

    expect(html).toContain('data-slot="formatting-settings-form"');
    expect(html).toContain('Page size');
    expect(html).toContain('Approved font');
    expect(html).toContain('Accent colour');
    expect(html).toContain('Font size (pt)');
    expect(html).toContain('Margins (mm)');
    expect(html).toContain('Spacing');
    expect(html).toContain('Restore defaults');
  });
});
