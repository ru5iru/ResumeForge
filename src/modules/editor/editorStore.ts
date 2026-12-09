import { create } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ResumeDocument, SectionKey } from '../core';
import type { StorageError } from '../storage';

export type EditorSectionId = 'contact' | SectionKey;
export type EditorSaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export interface EditorSessionState {
  readonly sessionToken: number;
  readonly activeResumeId: string | null;
  readonly document: ResumeDocument | null;
  readonly canonicalRevision: number | null;
  readonly activeSection: EditorSectionId;
  readonly isDirty: boolean;
  readonly saveStatus: EditorSaveStatus;
  readonly saveError: StorageError | null;
  readonly lastSavedAt: string | null;
}

export interface EditorSessionActions {
  openResume(doc: ResumeDocument): void;
  resetSession(): void;
  setActiveSection(section: EditorSectionId): void;
  applyLocalEdit(updater: (doc: ResumeDocument) => ResumeDocument): void;
  markSaving(expectedSessionToken?: number): void;
  applySavedDocument(saved: ResumeDocument, expectedSessionToken?: number): void;
  applySaveError(error: StorageError, expectedSessionToken?: number): void;
}

export type EditorStoreState = EditorSessionState & EditorSessionActions;

const INITIAL_SESSION_STATE: EditorSessionState = {
  sessionToken: 0,
  activeResumeId: null,
  document: null,
  canonicalRevision: null,
  activeSection: 'contact',
  isDirty: false,
  saveStatus: 'idle',
  saveError: null,
  lastSavedAt: null,
};

function createEditorStoreCreator() {
  return (
    set: (
      partial: Partial<EditorStoreState> | ((state: EditorStoreState) => Partial<EditorStoreState>),
    ) => void,
    get: () => EditorStoreState,
  ): EditorStoreState => ({
    ...INITIAL_SESSION_STATE,

    openResume(doc: ResumeDocument) {
      const cloned = structuredClone(doc);
      set((state) => ({
        sessionToken: state.sessionToken + 1,
        activeResumeId: cloned.id,
        document: cloned,
        canonicalRevision: cloned.revision,
        activeSection: 'contact',
        isDirty: false,
        saveStatus: 'idle',
        saveError: null,
        lastSavedAt: cloned.updatedAt,
      }));
    },

    resetSession() {
      set((state) => ({
        ...INITIAL_SESSION_STATE,
        sessionToken: state.sessionToken + 1,
      }));
    },

    setActiveSection(section: EditorSectionId) {
      set({ activeSection: section });
    },

    applyLocalEdit(updater: (doc: ResumeDocument) => ResumeDocument) {
      const current = get().document;
      if (!current) {
        return;
      }
      const nextDoc = updater(structuredClone(current));
      if (nextDoc.id !== current.id) {
        return;
      }
      set({
        document: nextDoc,
        isDirty: true,
        saveStatus: 'dirty',
        saveError: null,
      });
    },

    markSaving(expectedSessionToken?: number) {
      const state = get();
      if (expectedSessionToken !== undefined && expectedSessionToken !== state.sessionToken) {
        return;
      }
      if (!state.document) {
        return;
      }
      set({
        saveStatus: 'saving',
        saveError: null,
      });
    },

    applySavedDocument(saved: ResumeDocument, expectedSessionToken?: number) {
      const state = get();
      if (expectedSessionToken !== undefined && expectedSessionToken !== state.sessionToken) {
        return;
      }
      if (state.activeResumeId !== saved.id) {
        return;
      }
      const cloned = structuredClone(saved);
      set({
        document: cloned,
        canonicalRevision: cloned.revision,
        isDirty: false,
        saveStatus: 'saved',
        saveError: null,
        lastSavedAt: cloned.updatedAt,
      });
    },

    applySaveError(error: StorageError, expectedSessionToken?: number) {
      const state = get();
      if (expectedSessionToken !== undefined && expectedSessionToken !== state.sessionToken) {
        return;
      }
      set({
        saveStatus: 'error',
        saveError: error,
      });
    },
  });
}

export function createEditorStore(): StoreApi<EditorStoreState> {
  return createStore<EditorStoreState>(createEditorStoreCreator());
}

export const useEditorStore = create<EditorStoreState>(createEditorStoreCreator());
