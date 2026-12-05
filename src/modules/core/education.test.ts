import { describe, expect, it } from 'vitest';
import {
  createEmptyEducationEntry,
  createId,
  educationEntrySchema,
  educationSectionSchema,
} from './index';

describe('core education schema', () => {
  it('supports blank draft entries and omits optional field/grade/dates cleanly', () => {
    const draft = createEmptyEducationEntry();
    const parsed = educationEntrySchema.parse(draft);
    expect(parsed).toEqual(draft);
    expect(parsed.field).toBeUndefined();
    expect(parsed.grade).toBeUndefined();
    expect(parsed.start).toBeUndefined();
    expect(parsed.end).toBeUndefined();
  });

  it('preserves optional grades, year-only dates without inventing months, and Unicode text', () => {
    const entry = educationEntrySchema.parse({
      id: createId(),
      institution: 'ETH Zürich',
      qualification: 'M.Sc.',
      field: 'Computer Science',
      start: { year: 2018 },
      end: { year: 2020 },
      grade: '5.75 / 6.00 (With Distinction)',
    });

    expect(entry.institution).toBe('ETH Zürich');
    expect(entry.grade).toBe('5.75 / 6.00 (With Distinction)');
    expect(entry.start).toEqual({ year: 2018 });
    expect(entry.end).toEqual({ year: 2020 });
    expect('month' in (entry.start ?? {})).toBe(false);
    expect('month' in (entry.end ?? {})).toBe(false);

    // Graduation-year-only entry (end without start)
    const gradOnly = educationEntrySchema.parse({
      id: createId(),
      institution: 'Université de Montréal',
      qualification: 'B.Sc. Informatique',
      end: { year: 2018 },
    });
    expect(gradOnly.start).toBeUndefined();
    expect(gradOnly.end).toEqual({ year: 2018 });
    expect(gradOnly.grade).toBeUndefined();
  });

  it('rejects reversed known date ranges, duplicate entry IDs, control characters, and extra fields', () => {
    const reversed = educationEntrySchema.safeParse({
      id: createId(),
      institution: 'Example University',
      qualification: 'B.S.',
      start: { year: 2022 },
      end: { year: 2019 },
    });
    expect(reversed.success).toBe(false);

    const dupId = createId();
    const duplicateIds = educationSectionSchema.safeParse([
      { id: dupId, institution: 'Univ A', qualification: 'B.S.' },
      { id: dupId, institution: 'Univ B', qualification: 'M.S.' },
    ]);
    expect(duplicateIds.success).toBe(false);

    const controlChar = educationEntrySchema.safeParse({
      id: createId(),
      institution: 'Example\nUniversity',
      qualification: 'B.S.',
    });
    expect(controlChar.success).toBe(false);

    const extraField = educationEntrySchema.safeParse({
      id: createId(),
      institution: 'Example University',
      qualification: 'B.S.',
      gpaScale: 4,
    });
    expect(extraField.success).toBe(false);
  });
});
