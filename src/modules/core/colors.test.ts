import { describe, expect, it } from 'vitest';
import { ACCENT_PALETTE } from '../templates/accentPalette';
import {
  ACCENT_COLOR_HEX,
  contrastRatio,
  evaluateColorContrast,
  hexColorSchema,
  resumeColorsSchema,
} from './colors';
import { createEmptyResumeDocument } from './resume';
import { layoutSettingsSchema } from './layout';

describe('hex colour schema', () => {
  it.each(['#000000', '#FFFFFF', '#1A2B3C'])('accepts %s', (value) => {
    expect(hexColorSchema.safeParse(value).success).toBe(true);
  });
  it.each([
    '#fff',
    '#ffffff',
    'red',
    '000000',
    '#GGGGGG',
    '#1234567',
    '#12345',
    '',
    '#FFF}\\input{x}',
  ])('rejects %j', (value) => {
    expect(hexColorSchema.safeParse(value).success).toBe(false);
  });
  it('rejects unknown keys', () => {
    expect(resumeColorsSchema.safeParse({ background: '#FFFFFF', border: '#000000' }).success).toBe(
      false,
    );
  });
});

describe('contrastRatio', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });
  it('is symmetric', () => {
    expect(contrastRatio('#14365D', '#F5F5F5')).toBeCloseTo(
      contrastRatio('#F5F5F5', '#14365D'),
      10,
    );
  });
});

describe('evaluateColorContrast', () => {
  it('reports nothing without colours', () => {
    expect(evaluateColorContrast(undefined, 'navy')).toEqual([]);
    expect(evaluateColorContrast({}, 'navy')).toEqual([]);
  });
  it('accepts dark text on a light background and light text on a dark one', () => {
    expect(evaluateColorContrast({ background: '#FAF7F0', text: '#222222' }, 'navy')).toEqual([]);
    expect(
      evaluateColorContrast({ background: '#14213D', text: '#F5F5F5', heading: '#FFFFFF' }, 'none'),
    ).toEqual([]);
  });
  it('flags text below 4.5:1 and treats 4.5 as the boundary', () => {
    expect(evaluateColorContrast({ text: '#777777' }, 'none').map((i) => i.field)).toEqual([
      'text',
    ]);
    expect(evaluateColorContrast({ text: '#767676' }, 'none')).toEqual([]);
  });
  it('flags a heading colour separately; text-only colours imply the heading', () => {
    const issues = evaluateColorContrast({ background: '#FFFFFF', heading: '#BBBBBB' }, 'none');
    expect(issues.map((i) => i.field)).toEqual(['heading']);
    expect(
      evaluateColorContrast({ text: '#777777' }, 'none').some((i) => i.field === 'heading'),
    ).toBe(false);
  });
  it('flags an accent that disappears on a dark background, only when a background is set', () => {
    const dark = evaluateColorContrast({ background: '#20242A', text: '#FFFFFF' }, 'navy');
    expect(dark.map((i) => i.field)).toEqual(['accent']);
    expect(evaluateColorContrast({ text: '#000000' }, 'navy')).toEqual([]);
  });
});

describe('layout schema integration', () => {
  const base = createEmptyResumeDocument('t').layout;
  it('leaves documents without colours untouched', () => {
    expect(layoutSettingsSchema.safeParse(base).success).toBe(true);
  });
  it('blocks low-contrast colours with issues at the colours path', () => {
    const result = layoutSettingsSchema.safeParse({ ...base, colors: { text: '#CCCCCC' } });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.join('.') === 'colors.text')).toBe(true);
    }
  });
  it('blocks an accent that fails on the chosen background at the accent path', () => {
    const result = layoutSettingsSchema.safeParse({
      ...base,
      accent: 'navy',
      colors: { background: '#20242A', text: '#FFFFFF' },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.join('.') === 'accent')).toBe(true);
    }
  });
  it('accepts a valid scheme', () => {
    expect(
      layoutSettingsSchema.safeParse({
        ...base,
        colors: { background: '#FAF7F0', text: '#222222' },
      }).success,
    ).toBe(true);
  });
});

describe('accent hex table', () => {
  it('equals the template accent palette', () => {
    for (const [id, entry] of Object.entries(ACCENT_PALETTE)) {
      expect(ACCENT_COLOR_HEX[id as keyof typeof ACCENT_COLOR_HEX]).toBe(entry.hex);
    }
  });
});
