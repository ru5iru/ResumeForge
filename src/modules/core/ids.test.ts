import { describe, expect, it } from 'vitest';
import { createId, entityIdSchema, isValidId, nowUtcTimestamp, utcTimestampSchema } from './index';

describe('core entity IDs and UTC timestamps', () => {
  it('generates unique, valid RFC UUIDs via createId()', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      const id = createId();
      expect(isValidId(id)).toBe(true);
      expect(entityIdSchema.parse(id)).toBe(id);
      ids.add(id);
    }
    expect(ids.size).toBe(100);
  });

  it('rejects malformed, empty, or non-UUID identifiers', () => {
    for (const invalid of [
      '',
      'not-a-uuid',
      '12345',
      '../etc/passwd',
      '550e8400-e29b-41d4-a716-44665544000', // truncated
      '550e8400-e29b-01d4-a716-446655440000', // invalid version 0
    ]) {
      expect(isValidId(invalid), `expected "${invalid}" to be invalid`).toBe(false);
      expect(entityIdSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it('validates UTC ISO-8601 timestamps and rejects non-UTC or invalid dates', () => {
    const now = nowUtcTimestamp();
    expect(utcTimestampSchema.parse(now)).toBe(now);
    expect(utcTimestampSchema.safeParse('2026-12-05T10:15:30Z').success).toBe(true);
    expect(utcTimestampSchema.safeParse('2026-12-05T10:15:30.123Z').success).toBe(true);

    for (const invalid of [
      '',
      '2026-12-05',
      '2026-12-05T10:15:30+05:30',
      '2026-99-99T00:00:00Z',
      'not-a-date',
    ]) {
      expect(utcTimestampSchema.safeParse(invalid).success, `expected "${invalid}" to fail`).toBe(
        false,
      );
    }
  });
});
