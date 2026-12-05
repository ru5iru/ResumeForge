import { describe, expect, it } from 'vitest';
import {
  createEmptyExperienceEntry,
  createId,
  experienceEntrySchema,
  experienceSectionSchema,
} from './index';

describe('core experience and bullet schemas', () => {
  it('supports blank draft entries and complete current/past roles with Unicode', () => {
    const draft = createEmptyExperienceEntry();
    expect(experienceEntrySchema.parse(draft)).toEqual(draft);

    const currentRole = experienceEntrySchema.parse({
      id: createId(),
      company: 'Zürich Systems GmbH',
      role: 'Staff Engineer — Platform',
      location: 'Zürich, Schweiz',
      start: { year: 2023, month: 4 },
      current: true,
      bullets: [
        { id: createId(), text: 'Reduced p99 compile latency by 42% using deterministic caching.' },
        { id: createId(), text: 'Maintained 100% offline WebAssembly builds.' },
      ],
    });
    expect(currentRole.current).toBe(true);
    expect(currentRole.end).toBeUndefined();
    expect(currentRole.bullets).toHaveLength(2);

    const pastRole = experienceEntrySchema.parse({
      id: createId(),
      company: 'Acme Corp',
      role: 'Software Engineer',
      start: { year: 2020 },
      end: { year: 2023, month: 3 },
      current: false,
      bullets: [],
    });
    expect(pastRole.start).toEqual({ year: 2020 });
    expect(pastRole.end).toEqual({ year: 2023, month: 3 });
  });

  it('rejects a current role that also specifies an end date', () => {
    const result = experienceEntrySchema.safeParse({
      id: createId(),
      company: 'Example Ltd',
      role: 'Lead Developer',
      start: { year: 2022, month: 1 },
      end: { year: 2024, month: 6 },
      current: true,
      bullets: [],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join('.') === 'end')).toBe(true);
    }
  });

  it('flags known chronological errors while allowing indeterminate same-year mixed precision', () => {
    const reversedYears = experienceEntrySchema.safeParse({
      id: createId(),
      company: 'Example Ltd',
      role: 'Engineer',
      start: { year: 2025 },
      end: { year: 2023 },
      current: false,
      bullets: [],
    });
    expect(reversedYears.success).toBe(false);

    const reversedMonths = experienceEntrySchema.safeParse({
      id: createId(),
      company: 'Example Ltd',
      role: 'Engineer',
      start: { year: 2024, month: 10 },
      end: { year: 2024, month: 2 },
      current: false,
      bullets: [],
    });
    expect(reversedMonths.success).toBe(false);

    // Same-year mixed precision is not falsely flagged as reversed
    const mixedPrecision = experienceEntrySchema.safeParse({
      id: createId(),
      company: 'Example Ltd',
      role: 'Engineer',
      start: { year: 2024, month: 3 },
      end: { year: 2024 },
      current: false,
      bullets: [],
    });
    expect(mixedPrecision.success).toBe(true);
  });

  it('enforces unique entry IDs, unique bullet IDs, and strict fields', () => {
    const duplicateBulletId = createId();
    const dupBulletResult = experienceEntrySchema.safeParse({
      id: createId(),
      company: 'Example Ltd',
      role: 'Engineer',
      current: false,
      bullets: [
        { id: duplicateBulletId, text: 'First bullet' },
        { id: duplicateBulletId, text: 'Second bullet' },
      ],
    });
    expect(dupBulletResult.success).toBe(false);

    const duplicateEntryId = createId();
    const dupSectionResult = experienceSectionSchema.safeParse([
      { id: duplicateEntryId, company: 'A', role: 'Dev', current: false, bullets: [] },
      { id: duplicateEntryId, company: 'B', role: 'Dev', current: false, bullets: [] },
    ]);
    expect(dupSectionResult.success).toBe(false);

    const extraFieldResult = experienceEntrySchema.safeParse({
      id: createId(),
      company: 'Example Ltd',
      role: 'Engineer',
      current: false,
      bullets: [],
      salary: 200000,
    });
    expect(extraFieldResult.success).toBe(false);
  });
});
