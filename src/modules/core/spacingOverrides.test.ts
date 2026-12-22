import { describe, expect, it } from 'vitest';
import {
  createDefaultLayoutSettings,
  layoutSettingsSchema,
  SPACING_OVERRIDE_BOUNDS,
  SPACING_OVERRIDE_KEYS,
  spacingOverridesSchema,
} from './index';

describe('spacingOverrides schema (ADR-0009)', () => {
  it('leaves documents without overrides unchanged and does not add the field', () => {
    const parsed = layoutSettingsSchema.parse({});
    expect('spacingOverrides' in parsed).toBe(false);
    expect(createDefaultLayoutSettings()).not.toHaveProperty('spacingOverrides');
  });

  it('accepts empty, partial and full overrides at both bounds', () => {
    expect(spacingOverridesSchema.parse({})).toEqual({});
    expect(spacingOverridesSchema.parse({ sectionGapPt: 10 })).toEqual({ sectionGapPt: 10 });
    for (const key of SPACING_OVERRIDE_KEYS) {
      const { min, max } = SPACING_OVERRIDE_BOUNDS[key];
      expect(spacingOverridesSchema.safeParse({ [key]: min }).success).toBe(true);
      expect(spacingOverridesSchema.safeParse({ [key]: max }).success).toBe(true);
    }
    expect(
      layoutSettingsSchema.parse({ spacingOverrides: { lineSpread: 1.25 } }).spacingOverrides,
    ).toEqual({ lineSpread: 1.25 });
  });

  it('rejects out-of-range values, off-step values, non-numbers and unknown keys', () => {
    for (const key of SPACING_OVERRIDE_KEYS) {
      const { min, max, step } = SPACING_OVERRIDE_BOUNDS[key];
      expect(spacingOverridesSchema.safeParse({ [key]: min - step }).success).toBe(false);
      expect(spacingOverridesSchema.safeParse({ [key]: max + step }).success).toBe(false);
      expect(spacingOverridesSchema.safeParse({ [key]: min + step / 3 }).success).toBe(false);
      expect(spacingOverridesSchema.safeParse({ [key]: '4pt' }).success).toBe(false);
      expect(spacingOverridesSchema.safeParse({ [key]: Number.NaN }).success).toBe(false);
    }
    expect(spacingOverridesSchema.safeParse({ lineSpread: 1.05, extra: 1 }).success).toBe(false);
    expect(spacingOverridesSchema.safeParse({ sectionGapPt: '\\write18{id}' }).success).toBe(false);
  });

  it('keeps float steps exact enough for 0.05 and 0.5 increments', () => {
    expect(spacingOverridesSchema.safeParse({ lineSpread: 1.15 }).success).toBe(true);
    expect(spacingOverridesSchema.safeParse({ lineSpread: 0.95 }).success).toBe(true);
    expect(spacingOverridesSchema.safeParse({ bulletGapPt: 2.5 }).success).toBe(true);
    expect(spacingOverridesSchema.safeParse({ bulletGapPt: 2.25 }).success).toBe(false);
  });
});
