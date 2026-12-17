import { describe, expect, it } from 'vitest';
import { firstErrorMessage, getUnsavedInputMessage, hasTypedChanges } from './unsavedInput';

describe('unsaved input registry (RF-245)', () => {
  it('starts empty', () => {
    expect(getUnsavedInputMessage()).toBeNull();
  });

  it('finds the first message in nested validation results', () => {
    expect(firstErrorMessage({ ok: false, rowErrors: { 2: { start: 'Bad year' } } })).toBe(
      'Bad year',
    );
    expect(firstErrorMessage({ ok: false, error: 'Name the project' })).toBe('Name the project');
    expect(firstErrorMessage({ ok: false })).toBeNull();
  });

  it('ignores freshly added blank rows but not typed text', () => {
    expect(hasTypedChanges([{ id: 'a', name: '', current: false }], [])).toBe(false);
    expect(hasTypedChanges([{ id: 'a', name: 'CKAD' }], [])).toBe(true);
    expect(hasTypedChanges([], [{ id: 'a', name: 'CKAD' }])).toBe(true);
  });
});
