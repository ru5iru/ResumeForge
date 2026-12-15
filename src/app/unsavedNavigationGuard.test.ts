import { describe, expect, it, vi } from 'vitest';
import {
  getActiveUnsavedNavigationGuard,
  hasUnsavedEditorChanges,
  registerUnsavedNavigationGuard,
} from './unsavedNavigationGuard';

describe('unsavedNavigationGuard (RF-231)', () => {
  it('tracks active dirty state and detaches cleanly on cleanup', async () => {
    expect(hasUnsavedEditorChanges()).toBe(false);
    expect(getActiveUnsavedNavigationGuard()).toBeNull();

    let dirty = true;
    const discard = vi.fn(() => {
      dirty = false;
    });
    const flush = vi.fn(async () => {
      dirty = false;
      return true;
    });

    const detach = registerUnsavedNavigationGuard({
      hasUnsavedChanges: () => dirty,
      flushSave: flush,
      discardChanges: discard,
    });

    expect(hasUnsavedEditorChanges()).toBe(true);
    expect(await getActiveUnsavedNavigationGuard()?.flushSave()).toBe(true);
    expect(hasUnsavedEditorChanges()).toBe(false);

    dirty = true;
    getActiveUnsavedNavigationGuard()?.discardChanges();
    expect(discard).toHaveBeenCalledTimes(1);
    expect(hasUnsavedEditorChanges()).toBe(false);

    detach();
    expect(getActiveUnsavedNavigationGuard()).toBeNull();
  });
});
