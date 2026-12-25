import { describe, expect, it } from 'vitest';
import { ACCENT_COLOR_IDS, layoutSettingsSchema } from '../core';
import { createSyntheticFullResumeFixture } from './templateTestFixture';
import {
  ACCENT_PALETTE,
  buildAccentPreambleLines,
  computeContrastRatioAgainstWhite,
} from './accentPalette';
import { BUILTIN_TEMPLATES } from './defaultRegistry';

describe('RF-275: contrast-checked accent palette and template colour emission', () => {
  it('ensures every non-none palette colour meets WCAG AAA >= 7:1 contrast against white', () => {
    for (const accentId of ACCENT_COLOR_IDS) {
      const entry = ACCENT_PALETTE[accentId];
      expect(entry).toBeDefined();
      if (accentId === 'none') {
        expect(entry.rgb).toBeNull();
        expect(entry.hex).toBeNull();
        expect(buildAccentPreambleLines('none')).toEqual([]);
      } else {
        expect(entry.rgb).not.toBeNull();
        const ratio = computeContrastRatioAgainstWhite(entry.rgb!);
        expect(
          ratio,
          `${accentId} (${entry.hex}) contrast ratio ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(7.0);
      }
    }
  });

  it('parses legacy layout settings without accent as default none', () => {
    const parsed = layoutSettingsSchema.parse({
      templateId: 'classic',
      templateVersion: '1.0.0',
      pageSize: 'A4',
      fontId: 'lmodern',
      fontSizePt: 11,
      marginMm: 18,
      spacing: 'normal',
    });
    expect(parsed.accent).toBe('none');
  });

  it('emits zero color commands across all 7 templates when accent is none', () => {
    const base = createSyntheticFullResumeFixture();
    for (const tpl of BUILTIN_TEMPLATES) {
      const rendered = tpl.render({
        ...base,
        layout: { ...base.layout, templateId: tpl.metadata.id, accent: 'none' },
      });
      // Creative always draws a colour band (near-black when no accent), so it needs color.sty;
      // its accent behaviour is covered in executiveCreativeTemplates.test.ts (RF-319).
      if (tpl.metadata.id !== 'creative') {
        expect(rendered.source).not.toContain('\\usepackage{color}');
      }
      expect(rendered.source).not.toContain('\\definecolor{rfaccent}');
      expect(rendered.source).not.toContain('\\textcolor{rfaccent}');
      expect(rendered.source).not.toContain('\\color{rfaccent}');
    }
  });

  it('emits bare color.sty + lowercase rgb and applies accent only to name and heading rules', () => {
    const base = createSyntheticFullResumeFixture();
    for (const accentId of ACCENT_COLOR_IDS) {
      if (accentId === 'none') continue;
      for (const tpl of BUILTIN_TEMPLATES) {
        const rendered = tpl.render({
          ...base,
          layout: { ...base.layout, templateId: tpl.metadata.id, accent: accentId },
        });
        expect(rendered.source).toContain('\\usepackage{color}');
        expect(rendered.source).not.toContain('\\usepackage[rgb]{color}');
        expect(rendered.source).not.toContain('xcolor');
        expect(rendered.source).toContain('\\definecolor{rfaccent}{rgb}{');
        // Creative puts the name in white on the accent band instead of colouring it.
        if (tpl.metadata.id !== 'creative') {
          expect(rendered.source).toContain(`\\textcolor{rfaccent}{${base.contact.fullName}}`);
        }
        expect(rendered.source).toMatch(/\\color\{rfaccent\}|\\definecolor\{rfband\}/);
        // Body summary text and bullets must never be wrapped in accent colour
        expect(rendered.source).not.toContain(`\\textcolor{rfaccent}{${base.summary}`);
      }
    }
  });
});
