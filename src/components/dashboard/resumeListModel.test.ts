import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { filterAndSortResumes, formatLocalTimestamp } from './resumeListModel';

function doc(title: string, updatedAt: string) {
  return { ...createEmptyResumeDocument(title), createdAt: updatedAt, updatedAt };
}

const a = doc('alpha Backend', '2026-01-01T00:00:00.000Z');
const b = doc('Beta Frontend', '2026-01-03T00:00:00.000Z');
const c = doc('Gamma 10', '2026-01-02T00:00:00.000Z');
const d = doc('Gamma 2', '2026-01-04T00:00:00.000Z');
const all = [a, b, c, d];

describe('filterAndSortResumes (RF-208)', () => {
  it('sorts by recency, oldest, and name with numeric and case-insensitive ordering', () => {
    expect(filterAndSortResumes(all, '', 'updated-desc').map((r) => r.title)).toEqual([
      'Gamma 2',
      'Beta Frontend',
      'Gamma 10',
      'alpha Backend',
    ]);
    expect(filterAndSortResumes(all, '', 'updated-asc')[0]?.title).toBe('alpha Backend');
    expect(filterAndSortResumes(all, '', 'name-asc').map((r) => r.title)).toEqual([
      'alpha Backend',
      'Beta Frontend',
      'Gamma 2',
      'Gamma 10',
    ]);
    expect(filterAndSortResumes(all, '', 'name-desc')[0]?.title).toBe('Gamma 10');
  });

  it('filters by trimmed, case-insensitive substring and never mutates the input', () => {
    const copy = [...all];
    expect(filterAndSortResumes(all, '  GAMMA ', 'name-asc').map((r) => r.title)).toEqual([
      'Gamma 2',
      'Gamma 10',
    ]);
    expect(filterAndSortResumes(all, 'zzz', 'name-asc')).toEqual([]);
    expect(all).toEqual(copy);
  });

  it('matches Unicode names', () => {
    const list = [doc('José Müller', a.updatedAt), doc('Plain', b.updatedAt)];
    expect(filterAndSortResumes(list, 'müller', 'name-asc')).toHaveLength(1);
  });
});

describe('formatLocalTimestamp (RF-208)', () => {
  it('renders a local date and time rather than the raw ISO string', () => {
    const text = formatLocalTimestamp('2026-01-05T14:30:00.000Z');
    expect(text).not.toContain('T14:30');
    expect(text).toMatch(/2026/);
  });

  it('returns invalid input unchanged instead of throwing', () => {
    expect(formatLocalTimestamp('not a date')).toBe('not a date');
  });
});
