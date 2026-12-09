import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../core';
import { createEditorStore } from './editorStore';

describe('createEditorStore (Zustand session state)', () => {
  it('completely resets dirty flags, errors, active section, and canonical revision when switching resumes', () => {
    const store = createEditorStore();
    const resumeA = createEmptyResumeDocument('Resume A');
    const resumeB = { ...createEmptyResumeDocument('Resume B'), revision: 4 };

    store.getState().openResume(resumeA);
    const tokenA = store.getState().sessionToken;
    store.getState().setActiveSection('skills');
    store.getState().applyLocalEdit((doc) => ({ ...doc, title: 'Unsaved Edit A' }));
    store.getState().applySaveError({ kind: 'quota', message: 'Quota full' }, tokenA);

    expect(store.getState().isDirty).toBe(true);
    expect(store.getState().saveStatus).toBe('error');
    expect(store.getState().activeSection).toBe('skills');

    // Switch to Resume B -> ZERO state from Resume A may leak
    store.getState().openResume(resumeB);
    const stateB = store.getState();

    expect(stateB.sessionToken).toBeGreaterThan(tokenA);
    expect(stateB.activeResumeId).toBe(resumeB.id);
    expect(stateB.document?.title).toBe('Resume B');
    expect(stateB.canonicalRevision).toBe(4);
    expect(stateB.activeSection).toBe('contact');
    expect(stateB.isDirty).toBe(false);
    expect(stateB.saveStatus).toBe('idle');
    expect(stateB.saveError).toBeNull();

    // Late async save completion or error from Resume A must be ignored
    store.getState().applySavedDocument({ ...resumeA, revision: 2 }, tokenA);
    store.getState().applySaveError({ kind: 'storage', message: 'Late error A' }, tokenA);
    expect(store.getState().activeResumeId).toBe(resumeB.id);
    expect(store.getState().canonicalRevision).toBe(4);
    expect(store.getState().saveStatus).toBe('idle');
    expect(store.getState().saveError).toBeNull();
  });

  it('tracks local edits, saving state, canonical revision updates, and resetSession cleanly', () => {
    const store = createEditorStore();
    const doc = createEmptyResumeDocument('Initial');

    store.getState().openResume(doc);
    const token = store.getState().sessionToken;
    store.getState().applyLocalEdit((d) => ({ ...d, summary: 'Updated summary' }));
    expect(store.getState().isDirty).toBe(true);
    expect(store.getState().saveStatus).toBe('dirty');

    store.getState().markSaving(token);
    expect(store.getState().saveStatus).toBe('saving');

    store.getState().applySavedDocument({ ...doc, revision: 2, summary: 'Updated summary' }, token);
    expect(store.getState().canonicalRevision).toBe(2);
    expect(store.getState().isDirty).toBe(false);
    expect(store.getState().saveStatus).toBe('saved');

    store.getState().resetSession();
    expect(store.getState().activeResumeId).toBeNull();
    expect(store.getState().document).toBeNull();
    expect(store.getState().canonicalRevision).toBeNull();
  });
});
