import { describe, expect, it } from 'vitest';
import {
  APPROVED_FONT_IDS,
  createDefaultLayoutSettings,
  DEFAULT_LAYOUT_SETTINGS,
  getLocaleDefaultPageSize,
  layoutSettingsSchema,
  PAGE_SIZES,
  SPACING_MODES,
  TEMPLATE_IDS,
} from './index';

describe('core template layout settings schema', () => {
  it('produces deterministic A4 defaults matching schema parsing', () => {
    const first = createDefaultLayoutSettings();
    const second = createDefaultLayoutSettings();

    expect(first).toEqual(DEFAULT_LAYOUT_SETTINGS);
    expect(first).toEqual(second);
    expect(first).not.toBe(second); // fresh copy per call
    expect(layoutSettingsSchema.parse({})).toEqual(DEFAULT_LAYOUT_SETTINGS);
    expect(first.pageSize).toBe('A4');
    expect(first.templateId).toBe('classic');
    expect(first.fontId).toBe('lmodern');
  });

  it('accepts all approved templates, A4/Letter, approved fonts, bounded sizes/margins, and spacing modes', () => {
    for (const templateId of TEMPLATE_IDS) {
      for (const pageSize of PAGE_SIZES) {
        const parsed = layoutSettingsSchema.parse({
          templateId,
          templateVersion: '1.2.0',
          pageSize,
          fontId: APPROVED_FONT_IDS[1],
          fontSizePt: 10.5,
          marginMm: 12,
          spacing: SPACING_MODES[0],
        });
        expect(parsed.templateId).toBe(templateId);
        expect(parsed.pageSize).toBe(pageSize);
      }
    }

    const maxBounds = layoutSettingsSchema.parse({
      templateId: 'academic',
      templateVersion: '2.0.1',
      pageSize: 'Letter',
      fontId: 'charter',
      fontSizePt: 12,
      marginMm: 25,
      spacing: 'relaxed',
    });
    expect(maxBounds.fontSizePt).toBe(12);
    expect(maxBounds.marginMm).toBe(25);
  });

  it('rejects unapproved templates/fonts, out-of-range sizes/margins, malformed versions, and extra keys', () => {
    const base = createDefaultLayoutSettings();

    for (const invalid of [
      { ...base, templateId: 'custom-untrusted' },
      { ...base, templateId: '../classic' },
      { ...base, templateVersion: 'v1' },
      { ...base, templateVersion: '1.0' },
      { ...base, pageSize: 'Legal' },
      { ...base, fontId: 'ComicSans' },
      { ...base, fontId: 'https://fonts.googleapis.com/css2?family=Inter' },
      { ...base, fontSizePt: 9.5 },
      { ...base, fontSizePt: 12.5 },
      { ...base, fontSizePt: 10.3 },
      { ...base, marginMm: 11 },
      { ...base, marginMm: 26 },
      { ...base, marginMm: 18.5 },
      { ...base, spacing: 'ultra-dense' },
      { ...base, customPreamble: '\\write18{evil}' },
    ]) {
      expect(
        layoutSettingsSchema.safeParse(invalid).success,
        `expected ${JSON.stringify(invalid)} to be rejected`,
      ).toBe(false);
    }
  });

  it('defaults new resume paper size to Letter for US/CA/MX locales and A4 otherwise (RF-287)', () => {
    expect(getLocaleDefaultPageSize('en-US')).toBe('Letter');
    expect(getLocaleDefaultPageSize('en-CA')).toBe('Letter');
    expect(getLocaleDefaultPageSize('fr-CA')).toBe('Letter');
    expect(getLocaleDefaultPageSize('es-MX')).toBe('Letter');
    expect(getLocaleDefaultPageSize('en_us')).toBe('Letter');
    expect(getLocaleDefaultPageSize('en-GB')).toBe('A4');
    expect(getLocaleDefaultPageSize('de-DE')).toBe('A4');
    expect(getLocaleDefaultPageSize('fr-FR')).toBe('A4');
    expect(getLocaleDefaultPageSize('si-LK')).toBe('A4');
    expect(getLocaleDefaultPageSize('en')).toBe('A4');
    expect(getLocaleDefaultPageSize('')).toBe('A4');
  });
});
