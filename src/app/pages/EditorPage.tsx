import type { FormEvent } from 'react';
import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  createSingleFlightResumeCreator,
  exportSingleResumeBackup,
  RenameResumeDialog,
} from '../../components/dashboard';
import {
  addCustomSectionToList,
  addExperienceRole,
  buildFirstResumeChecklistProgress,
  CertificationsEditor,
  ContactForm,
  createBeforeUnloadGuard,
  CustomSectionEditor,
  EditorAutosaveBar,
  EditorExportMenu,
  EditorLayout,
  ChecklistReopenButton,
  EducationEditor,
  ExperienceBulletEditor,
  ExperienceDetailForm,
  ExperienceList,
  FirstResumeChecklist,
  FormattingSettingsForm,
  listSpacingSections,
  ManualEntryStarter,
  OptionalSectionEditor,
  ProjectsEditor,
  removeCustomSectionFromList,
  removeExperienceRoleById,
  reorderEntries,
  restoreCustomSectionToList,
  restoreExperienceRole,
  SectionOrderControls,
  SectionVisibilityControls,
  SkillsEditor,
  SuggestionsPanel,
  SummaryForm,
  toggleSectionVisibility,
  triggerJsonDraftDownload,
  UndoRemovalNotice,
  VolunteerEditor,
  type FirstResumeStep,
  type OptionalListSectionKind,
} from '../../components/editor';
import {
  clearUnsavedInput,
  getUnsavedInputMessage,
  useUnsavedInputMessage,
} from '../../components/editor/unsavedInput';
import { VersionHistoryPanel } from '../../components/history';
import { EditorPreviewWorkspace } from '../../components/preview';
import { EditorSourceWorkspace, type ActiveSourceSnapshot } from '../../components/source';
import { evaluateTemplateSelection, InlineTemplateSelector } from '../../components/templates';
import { Button, Dialog } from '../../components/ui';
import { AtsValidationPanel, runLocalAtsValidation } from '../../components/validation';
import type {
  BulletItem,
  CertificationEntry,
  Contact,
  CustomSection,
  EducationEntry,
  ExperienceEntry,
  LayoutSettings,
  ProjectEntry,
  ResumeDocument,
  SectionKey,
  SkillCategory,
  TemplateId,
  VolunteerEntry,
} from '../../modules/core';
import { toCustomSectionKey } from '../../modules/core';
import type { EditorSectionId } from '../../modules/editor';
import { useEditorStore } from '../../modules/editor';
import { registerUpdateActivity } from '../../modules/offline';
import {
  createAutosaveService,
  ensurePersistentStorageRequestedOnce,
  getStorageQuotaEstimate,
  resolveConflictByDuplicate,
  resolveConflictByReload,
  resumeRepository,
  versionRepository,
  type AutosaveController,
  type AutosaveStatus,
  type StorageQuotaEstimate,
  type UpdateResumePatch,
} from '../../modules/storage';
import type { AggregatedValidationReport } from '../../modules/validation';
import {
  clearLastOpenedResumeId,
  loadLastOpenedResumeId,
  saveLastOpenedResumeId,
} from '../lastOpenedResume';
import { APP_ROUTES } from '../routePaths';
import { registerUnsavedNavigationGuard } from '../unsavedNavigationGuard';
import { usePageTitle } from '../usePageTitle';
import { OptionalRegion } from '../OptionalRegion';

const PhotoPanel = lazy(() =>
  import('../../components/editor/PhotoPanel').then((module) => ({ default: module.PhotoPanel })),
);

type SavedRemoval = { readonly documentId: string; readonly label: string } & (
  | { readonly kind: 'role'; readonly entry: ExperienceEntry; readonly index: number }
  | {
      readonly kind: 'section';
      readonly section: CustomSection;
      readonly index: number;
      readonly orderIndex: number;
      readonly wasHidden: boolean;
    }
);

const checklistKey = (id: string) => `rf:checklist-dismissed:${id}`;

// Stored value: "1" = hidden, "0" = the person reopened it (so it is not auto-hidden again).
function readChecklistFlag(id: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(checklistKey(id));
  } catch {
    return null;
  }
}

function writeChecklistFlag(id: string, value: '0' | '1'): void {
  try {
    window.localStorage.setItem(checklistKey(id), value);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function EditorPage() {
  const { resumeId } = useParams();
  const navigate = useNavigate();
  const creatorRef = useRef(createSingleFlightResumeCreator(resumeRepository));
  const activeResumeId = useEditorStore((state) => state.activeResumeId);
  const storeDocument = useEditorStore((state) => state.document);
  const activeSection = useEditorStore((state) => state.activeSection);
  const isDirty = useEditorStore((state) => state.isDirty);
  const saveStatus = useEditorStore((state) => state.saveStatus);
  const saveError = useEditorStore((state) => state.saveError);
  const lastSavedAt = useEditorStore((state) => state.lastSavedAt);
  const sessionToken = useEditorStore((state) => state.sessionToken);
  const setActiveSection = useEditorStore((state) => state.setActiveSection);
  const applyLocalEdit = useEditorStore((state) => state.applyLocalEdit);

  const autosaveRef = useRef<AutosaveController | null>(null);
  const lastPatchRef = useRef<UpdateResumePatch | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>('idle');
  const [quotaEstimate, setQuotaEstimate] = useState<StorageQuotaEstimate | null>(null);
  const [conflictBusyAction, setConflictBusyAction] = useState<'reload' | 'duplicate' | null>(null);
  const [conflictErrorMessage, setConflictErrorMessage] = useState<string | null>(null);
  const [savingNewCopy, setSavingNewCopy] = useState(false);

  const [loadResult, setLoadResult] = useState<{
    readonly forId: string | null;
    readonly error: string | null;
    readonly notFound?: boolean;
  }>({ forId: null, error: null });
  const [creating, setCreating] = useState(false);
  const [panelStatus, setPanelStatus] = useState<{
    readonly scope: EditorSectionId | 'design';
    readonly text: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [savedRemoval, setSavedRemoval] = useState<SavedRemoval | null>(null);
  const [headerNotice, setHeaderNotice] = useState<{
    readonly kind: 'status' | 'error';
    readonly text: string;
  } | null>(null);
  const [activeSourceSnapshot, setActiveSourceSnapshot] = useState<ActiveSourceSnapshot | null>(
    null,
  );
  const [validationReport, setValidationReport] = useState<AggregatedValidationReport | null>(null);
  const [templateWarning, setTemplateWarning] = useState<string | null>(null);
  const [pendingAutoCompileTemplateId, setPendingAutoCompileTemplateId] =
    useState<TemplateId | null>(null);
  const [compiledForId, setCompiledForId] = useState<string | null>(null);
  const [compiledFit, setCompiledFit] = useState<{
    readonly documentId: string;
    readonly pageCount: number | null;
    readonly layoutKey: string;
  } | null>(null);
  const [exportedForId, setExportedForId] = useState<string | null>(null);
  const [returnToGeneratedToken, setReturnToGeneratedToken] = useState(0);
  const [versionListToken, setVersionListToken] = useState(0);
  const [dismissedChecklistIds, setDismissedChecklistIds] = useState<
    Readonly<Record<string, boolean>>
  >(() => ({}));
  const resumeTitleHeadingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (!storeDocument?.id) {
      return;
    }
    const heading = resumeTitleHeadingRef.current;
    if (!heading || typeof window === 'undefined') {
      return;
    }
    const active = window.document.activeElement;
    if (!active || active === window.document.body || active === window.document.documentElement) {
      heading.focus({ preventScroll: true });
    }
  }, [storeDocument?.id]);

  const isChecklistDismissed = (id: string): boolean => {
    const inMemory = dismissedChecklistIds[id];
    if (inMemory !== undefined) return inMemory;
    return readChecklistFlag(id) === '1';
  };

  const handleDismissChecklist = (id: string) => {
    setDismissedChecklistIds((prev) => ({ ...prev, [id]: true }));
    writeChecklistFlag(id, '1');
  };

  const handleReopenChecklist = (id: string) => {
    setDismissedChecklistIds((prev) => ({ ...prev, [id]: false }));
    writeChecklistFlag(id, '0');
  };

  const handleSelectChecklistStep = (step: FirstResumeStep) => {
    if (step.targetSection) {
      handleSelectSection(step.targetSection);
      if (typeof window !== 'undefined') {
        const contentTab = window.document.querySelector<HTMLButtonElement>(
          '[data-workspace-tab-button="content"]',
        );
        if (contentTab && contentTab.getAttribute('aria-selected') !== 'true') {
          contentTab.click();
        }
        window.document
          .querySelector<HTMLElement>('[data-slot="editor-form-area"]')
          ?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }

    if (typeof window !== 'undefined') {
      const previewTab = window.document.querySelector<HTMLButtonElement>(
        '[data-workspace-tab-button="preview"]',
      );
      if (previewTab && previewTab.offsetParent !== null) {
        previewTab.click();
      }
      const secondary = window.document.querySelector<HTMLElement>('[data-slot="split-secondary"]');
      if (secondary) {
        secondary.scrollIntoView({ block: 'nearest' });
        // Brief ring so the step gives visible feedback when the pane is already on screen.
        const ring = ['ring-2', 'ring-focus-ring', 'ring-offset-2', 'rounded-md'];
        secondary.classList.add(...ring);
        window.setTimeout(() => secondary.classList.remove(...ring), 1200);
      }
    }
  };

  useEffect(() => {
    if (!resumeId) {
      let active = true;
      void (async () => {
        const lastId = loadLastOpenedResumeId();
        if (lastId) {
          const lastResult = await resumeRepository.get(lastId);
          if (!active) return;
          if (lastResult.ok) {
            void navigate(`${APP_ROUTES.editor}/${lastResult.value.id}`, { replace: true });
            return;
          }
          clearLastOpenedResumeId(lastId);
        }

        const listResult = await resumeRepository.list();
        if (!active) return;
        if (listResult.ok && listResult.value.length > 0 && listResult.value[0]) {
          void navigate(`${APP_ROUTES.editor}/${listResult.value[0].id}`, { replace: true });
          return;
        }

        useEditorStore.getState().resetSession();
      })();

      return () => {
        active = false;
      };
    }

    let active = true;
    void resumeRepository.get(resumeId).then((result) => {
      if (!active) return;
      if (result.ok) {
        saveLastOpenedResumeId(result.value.id);
        useEditorStore.getState().openResume(result.value);
        setLoadResult({ forId: resumeId, error: null });
      } else {
        useEditorStore.getState().resetSession();
        setLoadResult({
          forId: resumeId,
          error: result.error.kind === 'not_found' ? null : result.error.message,
          notFound: result.error.kind === 'not_found',
        });
      }
    });

    return () => {
      active = false;
    };
  }, [navigate, resumeId]);

  // After a failed save, move keyboard and screen-reader focus to the first invalid field so the
  // person lands on what needs fixing instead of staying on the Save button.
  useEffect(() => {
    function focusFirstInvalid() {
      window.setTimeout(() => {
        const first = window.document.querySelector<HTMLElement>(
          '[data-slot="editor-form-area"] [aria-invalid="true"]',
        );
        if (first && window.document.activeElement !== first) first.focus();
      }, 60);
    }
    window.document.addEventListener('submit', focusFirstInvalid);
    return () => window.document.removeEventListener('submit', focusFirstInvalid);
  }, []);

  const loading = Boolean(resumeId) && loadResult.forId !== resumeId;
  const document = resumeId && activeResumeId === resumeId ? storeDocument : null;

  const checklistProgress = document
    ? buildFirstResumeChecklistProgress({
        document,
        hasCompiledPreview: compiledForId === document.id,
        hasExported: exportedForId === document.id,
      })
    : null;
  const checklistDocumentId = document?.id ?? null;
  const checklistComplete = checklistProgress !== null && checklistProgress.nextStep === null;

  // Finishing the last step shows "5 of 5 complete" briefly, then hides the strip for good.
  useEffect(() => {
    if (!checklistComplete || checklistDocumentId === null) return;
    // A person who reopened a finished checklist keeps it open.
    if (readChecklistFlag(checklistDocumentId) === '0') return;
    const timer = window.setTimeout(() => handleDismissChecklist(checklistDocumentId), 6000);
    return () => window.clearTimeout(timer);
  }, [checklistComplete, checklistDocumentId]);

  usePageTitle(document?.title, 'Editor');
  const saving = saveStatus === 'saving';
  const errorMessage =
    actionError ??
    saveError?.message ??
    (resumeId && loadResult.forId === resumeId ? loadResult.error : null);
  const hasSaveError =
    Boolean(errorMessage) || saveStatus === 'error' || autosaveStatus === 'error';

  const getScopedStatus = (scope: EditorSectionId | 'design'): string | null => {
    if (hasSaveError || !panelStatus || panelStatus.scope !== scope) {
      return null;
    }
    return panelStatus.text;
  };

  const unsavedInputMessage = useUnsavedInputMessage();
  const [pendingSection, setPendingSection] = useState<EditorSectionId | null>(null);

  const clearPanelStatus = useCallback(() => {
    setPanelStatus(null);
  }, []);

  const handleInvalidDraft = useCallback(() => {
    // The last valid snapshot stays queued; what cannot be saved yet is tracked by
    // the editors themselves (see unsavedInput).
    setPanelStatus(null);
  }, []);

  useEffect(() => {
    if (!document) {
      autosaveRef.current?.dispose();
      autosaveRef.current = null;
      return;
    }

    const controller = createAutosaveService({
      resumeId: document.id,
      initialRevision: document.revision,
      debounceMs: 800,
      onSaved: (savedDoc) => {
        const currentToken = useEditorStore.getState().sessionToken;
        useEditorStore.getState().applySavedDocument(savedDoc, currentToken);
        setActionError(null);
        void ensurePersistentStorageRequestedOnce();
      },
      onStateChange: (state) => {
        setAutosaveStatus(state.status);
        const currentToken = useEditorStore.getState().sessionToken;
        if (state.status === 'error' && state.error) {
          useEditorStore.getState().applySaveError(state.error, currentToken);
          setPanelStatus(null);
          setActionError(state.error.message);
          if (state.error.kind === 'quota') {
            void getStorageQuotaEstimate().then((estimate) => setQuotaEstimate(estimate));
          }
        }
      },
    });
    autosaveRef.current = controller;
    const detachFlush = controller.attachNavigationFlush();
    // An application update must save pending edits first (RF-205).
    const detachUpdateActivity = registerUpdateActivity('editor-autosave', {
      hasUnsavedChanges: () =>
        controller.getState().hasPendingChanges ||
        useEditorStore.getState().isDirty ||
        useEditorStore.getState().saveStatus === 'saving' ||
        getUnsavedInputMessage() !== null,
      flushSave: async () => {
        const flushed = await controller.flush();
        return (flushed === null || flushed.ok) && getUnsavedInputMessage() === null;
      },
    });
    const detachNavGuard = registerUnsavedNavigationGuard({
      hasUnsavedChanges: () =>
        controller.getState().hasPendingChanges ||
        useEditorStore.getState().isDirty ||
        useEditorStore.getState().saveStatus === 'saving' ||
        getUnsavedInputMessage() !== null,
      flushSave: async () => {
        const flushed = await controller.flush();
        return (flushed === null || flushed.ok) && getUnsavedInputMessage() === null;
      },
      discardChanges: () => {
        clearUnsavedInput();
        controller.clearPending();
        const latestDoc = useEditorStore.getState().document;
        if (latestDoc) {
          useEditorStore.getState().openResume(latestDoc);
        }
      },
    });
    const detachUnload = createBeforeUnloadGuard(
      () =>
        controller.getState().hasPendingChanges ||
        useEditorStore.getState().isDirty ||
        useEditorStore.getState().saveStatus === 'saving' ||
        getUnsavedInputMessage() !== null,
    );

    return () => {
      detachNavGuard();
      detachUpdateActivity();
      detachUnload();
      detachFlush();
      if (controller.getState().hasPendingChanges) {
        void controller.flush().finally(() => {
          controller.dispose();
        });
      } else {
        controller.dispose();
      }
      if (autosaveRef.current === controller) {
        autosaveRef.current = null;
      }
    };
    // Re-initialize autosave lifecycle only when active document ID changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

  useEffect(() => {
    if (document) {
      autosaveRef.current?.syncRevision(document.revision);
    }
  }, [document]);

  const scheduleAutosave = useCallback((patch: UpdateResumePatch) => {
    lastPatchRef.current = patch;
    setActionError(null);
    setPanelStatus(null);
    autosaveRef.current?.schedule(patch);
  }, []);

  const switchSection = useCallback(
    (nextSection: EditorSectionId) => {
      if (autosaveRef.current?.getState().hasPendingChanges) {
        void autosaveRef.current.flush();
      }
      setPanelStatus(null);
      setActionError(null);
      setActiveSection(nextSection);
    },
    [setActiveSection],
  );

  const handleSelectSection = useCallback(
    (nextSection: EditorSectionId) => {
      if (nextSection !== activeSection && getUnsavedInputMessage('section') !== null) {
        setPendingSection(nextSection);
        return;
      }
      switchSection(nextSection);
    },
    [activeSection, switchSection],
  );

  async function persistPatch(
    patch: UpdateResumePatch,
    messagePrefix: string,
    scope: EditorSectionId | 'design' | null = activeSection,
  ) {
    if (!document || saving) {
      return null;
    }
    const token = sessionToken;
    lastPatchRef.current = patch;
    setActionError(null);
    setPanelStatus(null);

    if (autosaveRef.current?.getState().hasPendingChanges) {
      const flushResult = await autosaveRef.current.flush();
      if (flushResult && !flushResult.ok) {
        return null;
      }
    }

    const release = await autosaveRef.current?.hold();
    useEditorStore.getState().markSaving(token);
    const latestRevision = useEditorStore.getState().canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, latestRevision, patch);
    if (result.ok) {
      autosaveRef.current?.syncRevision(result.value.revision);
    }
    release?.();

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      void ensurePersistentStorageRequestedOnce();
      if (scope !== null) {
        setPanelStatus({ scope, text: messagePrefix });
      }
      return result.value;
    }

    useEditorStore.getState().applySaveError(result.error, token);
    setPanelStatus(null);
    setActionError(result.error.message);
    if (result.error.kind === 'quota') {
      void getStorageQuotaEstimate().then((estimate) => setQuotaEstimate(estimate));
    }
    return null;
  }

  async function handleRetrySave() {
    if (!document) return;
    const patch: UpdateResumePatch = lastPatchRef.current ?? {
      title: document.title,
      contact: document.contact,
      summary: document.summary,
      experience: document.experience,
      education: document.education,
      skills: document.skills,
      projects: document.projects,
      certifications: document.certifications,
      achievements: document.achievements,
      languages: document.languages,
      publications: document.publications,
      customSections: document.customSections,
      sectionOrder: document.sectionOrder,
      hiddenSections: document.hiddenSections,
      layout: document.layout,
    };
    await persistPatch(patch, 'Retried save');
  }

  async function handleReloadLatestFromConflict() {
    if (!document || conflictBusyAction) return;
    setConflictBusyAction('reload');
    setConflictErrorMessage(null);
    const result = await resolveConflictByReload(document.id);
    setConflictBusyAction(null);
    if (result.ok) {
      autosaveRef.current?.clearPending();
      useEditorStore.getState().openResume(result.value);
      autosaveRef.current?.syncRevision(result.value.revision);
      setActionError(null);
      setPanelStatus(null);
      setHeaderNotice({ kind: 'status', text: 'Reloaded the latest saved version.' });
    } else {
      setConflictErrorMessage(result.error.message);
    }
  }

  async function handleSaveDuplicateFromConflict() {
    if (!document || conflictBusyAction) return;
    setConflictBusyAction('duplicate');
    setConflictErrorMessage(null);
    const result = await resolveConflictByDuplicate(document);
    setConflictBusyAction(null);
    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setConflictErrorMessage(result.error.message);
    }
  }

  async function handleSaveAsNewCopy() {
    if (!document || savingNewCopy) return;
    setSavingNewCopy(true);
    setActionError(null);
    const pending = lastPatchRef.current;
    const mergedTitle = (pending?.title ?? document.title).trim();
    const copyTitle =
      mergedTitle.length > 0 ? `${mergedTitle} (Recovered copy)` : 'Recovered Resume';
    const result = await resumeRepository.create({
      title: copyTitle.slice(0, 200),
      contact: pending?.contact ?? document.contact,
      ...(pending && 'summary' in pending
        ? pending.summary !== undefined
          ? { summary: pending.summary }
          : {}
        : document.summary !== undefined
          ? { summary: document.summary }
          : {}),
      experience: pending?.experience ?? document.experience,
      education: pending?.education ?? document.education,
      skills: pending?.skills ?? document.skills,
      projects: pending?.projects ?? document.projects,
      certifications: pending?.certifications ?? document.certifications,
      achievements: pending?.achievements ?? document.achievements,
      languages: pending?.languages ?? document.languages,
      publications: pending?.publications ?? document.publications,
      customSections: pending?.customSections ?? document.customSections,
      sectionOrder: pending?.sectionOrder ?? document.sectionOrder,
      hiddenSections: pending?.hiddenSections ?? document.hiddenSections,
      layout: pending?.layout ? { ...document.layout, ...pending.layout } : document.layout,
    });
    setSavingNewCopy(false);
    if (result.ok) {
      autosaveRef.current?.clearPending();
      lastPatchRef.current = null;
      setHeaderNotice({
        kind: 'status',
        text: `Saved your edits as a new copy: "${result.value.title}".`,
      });
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`, { replace: true });
    } else {
      setActionError(result.error.message);
    }
  }

  async function handleCreateBlankManually() {
    if (creatorRef.current.isInFlight()) {
      return;
    }
    setCreating(true);
    setActionError(null);
    const result = await creatorRef.current.submit();
    setCreating(false);

    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setActionError(result.error.message);
    }
  }

  async function handleSaveContact(contact: Contact) {
    await persistPatch({ contact }, 'Saved contact', 'contact');
  }

  async function handleSaveSummary(summary: string | undefined) {
    await persistPatch(
      { summary },
      summary === undefined ? 'Excluded blank summary' : 'Saved summary',
      'summary',
    );
  }

  async function handleSaveExperience(nextEntries: ExperienceEntry[], messagePrefix: string) {
    return persistPatch({ experience: nextEntries }, messagePrefix, 'experience');
  }

  async function handleRemoveRole(id: string) {
    if (!document) return;
    const index = document.experience.findIndex((entry) => entry.id === id);
    const removedEntry = document.experience[index];
    if (!removedEntry) return;
    const saved = await handleSaveExperience(
      removeExperienceRoleById(document.experience, id),
      'Removed experience role',
    );
    if (saved) {
      setSavedRemoval({
        documentId: document.id,
        kind: 'role',
        label: 'experience role',
        entry: removedEntry,
        index,
      });
    }
  }

  async function handleRemoveCustomSection(customId: string) {
    if (!document) return;
    const index = document.customSections.findIndex((section) => section.id === customId);
    const section = document.customSections[index];
    if (!section) return;
    const key = toCustomSectionKey(customId);
    const orderIndex = document.sectionOrder.indexOf(key);
    const wasHidden = document.hiddenSections.includes(key);
    const removed = removeCustomSectionFromList(
      document.customSections,
      document.sectionOrder,
      document.hiddenSections,
      customId,
    );
    const saved = await handleSaveCustomSections(
      removed.customSections,
      removed.sectionOrder,
      removed.hiddenSections,
      'Removed custom section',
      'achievements',
    );
    if (saved) {
      setSavedRemoval({
        documentId: document.id,
        kind: 'section',
        label: `the “${section.heading}” section`,
        section,
        index,
        orderIndex,
        wasHidden,
      });
    }
  }

  async function handleUndoSavedRemoval() {
    if (!document || !savedRemoval || savedRemoval.documentId !== document.id) return;
    const pending = savedRemoval;
    setSavedRemoval(null);
    if (pending.kind === 'role') {
      await handleSaveExperience(
        restoreExperienceRole(document.experience, pending.entry, pending.index),
        'Restored experience role',
      );
      return;
    }
    const restored = restoreCustomSectionToList(
      document.customSections,
      document.sectionOrder,
      document.hiddenSections,
      pending,
    );
    await handleSaveCustomSections(
      restored.customSections,
      restored.sectionOrder,
      restored.hiddenSections,
      'Restored custom section',
      toCustomSectionKey(pending.section.id),
    );
  }

  async function handleSaveEducation(nextEntries: EducationEntry[]) {
    await persistPatch({ education: nextEntries }, 'Saved education', 'education');
  }

  async function handleSaveSkills(nextSkills: SkillCategory[]) {
    await persistPatch({ skills: nextSkills }, 'Saved skills', 'skills');
  }

  async function handleSaveProjects(nextProjects: ProjectEntry[]) {
    await persistPatch({ projects: nextProjects }, 'Saved projects', 'projects');
  }

  async function handleSaveCertifications(nextCertifications: CertificationEntry[]) {
    await persistPatch(
      { certifications: nextCertifications },
      'Saved certifications',
      'certifications',
    );
  }

  async function handleSaveOptionalList(kind: OptionalListSectionKind, nextItems: BulletItem[]) {
    const patch =
      kind === 'achievements'
        ? { achievements: nextItems }
        : kind === 'languages'
          ? { languages: nextItems }
          : { publications: nextItems };
    await persistPatch(patch, `Saved ${kind}`, kind);
  }

  async function handleSaveCustomSections(
    nextCustomSections: CustomSection[],
    nextSectionOrder: SectionKey[],
    nextHiddenSections: SectionKey[],
    messagePrefix: string,
    selectSection?: SectionKey,
  ) {
    const saved = await persistPatch(
      {
        customSections: nextCustomSections,
        sectionOrder: nextSectionOrder,
        hiddenSections: nextHiddenSections,
      },
      messagePrefix,
      selectSection ?? activeSection,
    );
    if (saved && selectSection) {
      handleSelectSection(selectSection);
    }
    return saved;
  }

  async function handleToggleSectionVisibility(sectionKey: SectionKey) {
    if (!document) return;
    const nextHidden = toggleSectionVisibility(document.hiddenSections, sectionKey);
    await persistPatch({ hiddenSections: nextHidden }, 'Updated section visibility', 'design');
  }

  async function handleReorderSections(nextSectionOrder: SectionKey[]) {
    await persistPatch({ sectionOrder: nextSectionOrder }, 'Updated section order', 'design');
  }

  async function handleApplyRecommendedSectionOrder(
    nextSectionOrder: SectionKey[],
    templateName: string,
  ) {
    if (!document || saving) {
      return;
    }
    const snapshotResult = await versionRepository.createSnapshot({
      resumeId: document.id,
      sourceMode: activeSourceSnapshot?.mode ?? 'generated',
      label: `Before ${templateName} recommended section order`,
    });
    if (!snapshotResult.ok) {
      setActionError(
        `Could not save a restore snapshot before reordering sections: ${snapshotResult.error.message}`,
      );
      return;
    }
    setVersionListToken((n) => n + 1);
    await persistPatch(
      { sectionOrder: nextSectionOrder },
      `Applied ${templateName} recommended section order (previous order saved in version history)`,
      'design',
    );
  }

  async function handleSaveLayout(nextLayout: LayoutSettings) {
    await persistPatch({ layout: nextLayout }, 'Saved formatting settings', 'design');
  }

  async function handleDownloadPlainText() {
    if (!document) return;
    const [{ buildPlainTextDownload }, { triggerBrowserFileDownload }] = await Promise.all([
      import('../../modules/export/plainTextExport'),
      import('../../modules/export/sourceDownload'),
    ]);
    const artifact = buildPlainTextDownload(document);
    triggerBrowserFileDownload(artifact);
    setHeaderNotice({ kind: 'status', text: `Downloaded plain text: ${artifact.filename}` });
  }

  async function handleSelectInlineTemplate(nextTemplateId: TemplateId) {
    if (!document || saving) {
      return;
    }
    setTemplateWarning(null);
    if (nextTemplateId === document.layout.templateId) {
      if (activeSourceSnapshot?.mode === 'generated') {
        setPendingAutoCompileTemplateId(nextTemplateId);
      }
      return;
    }

    if (activeSourceSnapshot?.mode === 'custom') {
      setTemplateWarning(
        'Custom LaTeX source mode is active. Switch back to generated mode or confirm in the source panel before applying a new template.',
      );
      return;
    }

    const evaluation = evaluateTemplateSelection(document, nextTemplateId);
    if (evaluation.kind === 'error') {
      setTemplateWarning(evaluation.message);
      return;
    }
    if (evaluation.kind === 'requires_custom_source_confirmation') {
      setTemplateWarning(evaluation.reason);
      return;
    }

    const snapshotResult = await versionRepository.createSnapshot({
      resumeId: document.id,
      sourceMode: activeSourceSnapshot?.mode ?? 'generated',
      label: `Before switching to ${nextTemplateId} template`,
    });
    if (snapshotResult.ok) {
      setVersionListToken((t) => t + 1);
    }

    const statusLabel = evaluation.resetNotice
      ? `Applied ${nextTemplateId} template. ${evaluation.resetNotice}`
      : `Applied ${nextTemplateId} template`;
    const saved = await persistPatch({ layout: evaluation.nextLayout }, statusLabel, 'design');
    if (saved) {
      setPendingAutoCompileTemplateId(nextTemplateId);
    } else {
      const latestErr = useEditorStore.getState().saveError;
      if (latestErr) {
        setTemplateWarning(latestErr.message);
      }
    }
  }

  async function handleFlushBeforeVersionAction(): Promise<boolean> {
    const flushed = await autosaveRef.current?.flush();
    return !flushed || flushed.ok;
  }

  function handleVersionRestored(restored: ResumeDocument) {
    autosaveRef.current?.clearPending();
    useEditorStore.getState().openResume(restored);
    autosaveRef.current?.syncRevision(restored.revision);
    setActionError(null);
    setPanelStatus(null);
    setHeaderNotice({ kind: 'status', text: 'Restored a saved version.' });
  }

  async function handleConfirmRename(title: string) {
    if (!document || renaming) {
      return;
    }
    setRenaming(true);
    setRenameError(null);
    const saved = await persistPatch({ title }, 'Renamed', null);
    setRenaming(false);
    if (saved) {
      setRenameOpen(false);
      setHeaderNotice({ kind: 'status', text: `Renamed resume to "${saved.title}".` });
    } else {
      setRenameError(
        useEditorStore.getState().saveError?.message ??
          'The name could not be saved. Wait for the current save to finish and try again.',
      );
    }
  }

  async function handleExportBackup() {
    if (!document || exportingBackup) {
      return;
    }
    setExportingBackup(true);
    setHeaderNotice(null);
    // Save pending edits first so the backup contains what is on screen.
    const flushResult = await autosaveRef.current?.flush();
    if (flushResult && !flushResult.ok) {
      setExportingBackup(false);
      setHeaderNotice({
        kind: 'error',
        text: `Your latest edits could not be saved, so no backup was made: ${flushResult.error.message}`,
      });
      return;
    }
    const outcome = await exportSingleResumeBackup(document.id);
    setExportingBackup(false);
    setHeaderNotice(
      outcome.ok
        ? { kind: 'status', text: `Exported backup of this resume: ${outcome.filename}` }
        : { kind: 'error', text: outcome.message },
    );
  }

  async function handleSaveManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!document) {
      return;
    }
    await persistPatch(
      {
        title: document.title,
        contact: document.contact,
        summary: document.summary,
      },
      'Saved',
    );
  }

  if (resumeId && !document && loadResult.forId === resumeId && loadResult.notFound) {
    return (
      <section
        data-slot="resume-not-found"
        aria-labelledby="resume-not-found-heading"
        className="mx-auto flex w-full max-w-2xl flex-col gap-3 rounded-md border border-border bg-surface p-6 text-text shadow-sm"
      >
        <h1 id="resume-not-found-heading" className="m-0 text-2xl font-medium">
          Resume not found
        </h1>
        <p className="m-0 text-sm text-text-secondary">
          This resume doesn&apos;t exist or was deleted. It is not stored in this browser, so the
          link may have been copied from another device or browser profile.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={APP_ROUTES.dashboard}
            className="rf-interactive inline-flex h-9 items-center rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover active:bg-accent-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Back to dashboard
          </Link>
          <Link
            to={APP_ROUTES.create}
            className="rf-interactive inline-flex h-9 items-center rounded-sm border border-border-strong bg-surface px-4 text-sm font-medium text-text no-underline shadow-sm hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Create a new resume
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {!document ? (
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="mt-0 mb-1 text-2xl font-medium text-text">Resume editor</h1>
            <p className="m-0 text-sm text-text-secondary">
              {resumeId
                ? 'Opening your resume…'
                : 'Create a resume, or open one from the Dashboard.'}
            </p>
          </div>
        </header>
      ) : null}
      {headerNotice ? (
        <p
          role={headerNotice.kind === 'error' ? 'alert' : 'status'}
          className={
            headerNotice.kind === 'error'
              ? 'm-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger'
              : 'm-0 rounded-sm border border-border bg-surface-muted px-3 py-2 text-sm text-success'
          }
        >
          {headerNotice.text}
        </p>
      ) : null}
      <UndoRemovalNotice
        notice={
          savedRemoval && document && savedRemoval.documentId === document.id
            ? { label: savedRemoval.label }
            : null
        }
        onUndo={() => void handleUndoSavedRemoval()}
        onDismiss={() => setSavedRemoval(null)}
        disabled={saving}
      />
      <RenameResumeDialog
        currentTitle={renameOpen && document ? document.title : null}
        renaming={renaming}
        errorMessage={renameError}
        onCancel={() => {
          setRenameOpen(false);
          setRenameError(null);
        }}
        onConfirm={(title) => void handleConfirmRename(title)}
      />
      {document ? (
        <EditorAutosaveBar
          document={document}
          headerSlot={
            <h1
              ref={resumeTitleHeadingRef}
              tabIndex={-1}
              data-slot="editor-resume-title"
              className="m-0 max-w-[28rem] truncate text-lg font-medium text-text sm:text-xl"
            >
              {document.title}
            </h1>
          }
          actionsSlot={
            <>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Rename ${document.title}`}
                onClick={() => {
                  setRenameError(null);
                  setRenameOpen(true);
                }}
              >
                Rename
              </Button>
              <EditorExportMenu
                items={[
                  {
                    id: 'backup',
                    label: 'Export backup',
                    ariaLabel: `Export backup of ${document.title}`,
                    loading: exportingBackup,
                    onSelect: () => void handleExportBackup(),
                  },
                  {
                    id: 'plain-text',
                    label: 'Download plain text',
                    onSelect: () => void handleDownloadPlainText(),
                  },
                  {
                    id: 'draft-json',
                    label: 'Export latest draft (JSON)',
                    onSelect: () => {
                      triggerJsonDraftDownload(document);
                      setHeaderNotice({
                        kind: 'status',
                        text: 'Exported latest local draft (JSON)',
                      });
                    },
                  },
                ]}
              />
            </>
          }
          checklistSlot={
            checklistProgress ? (
              isChecklistDismissed(document.id) ? (
                <ChecklistReopenButton onReopen={() => handleReopenChecklist(document.id)} />
              ) : (
                <FirstResumeChecklist
                  progress={checklistProgress}
                  onSelectStep={handleSelectChecklistStep}
                  onDismiss={() => handleDismissChecklist(document.id)}
                />
              )
            ) : null
          }
          saveStatus={
            autosaveStatus === 'dirty' || autosaveStatus === 'saving' || autosaveStatus === 'error'
              ? autosaveStatus
              : isDirty && saveStatus === 'idle'
                ? 'dirty'
                : autosaveStatus === 'saved' && saveStatus === 'idle'
                  ? 'saved'
                  : saveStatus
          }
          saveError={saveError}
          lastSavedAt={lastSavedAt}
          quotaEstimate={quotaEstimate}
          conflictBusyAction={conflictBusyAction}
          conflictErrorMessage={conflictErrorMessage}
          savingNewCopy={savingNewCopy}
          onRetrySave={() => void handleRetrySave()}
          onExportDraft={() => {
            triggerJsonDraftDownload(document);
            setHeaderNotice({ kind: 'status', text: 'Exported latest local draft (JSON)' });
          }}
          onReloadLatest={() => void handleReloadLatestFromConflict()}
          onSaveAsDuplicate={() => void handleSaveDuplicateFromConflict()}
          onSaveAsNewCopy={() => void handleSaveAsNewCopy()}
          onDismissConflict={() => setConflictErrorMessage(null)}
          unsavedInputMessage={unsavedInputMessage}
        />
      ) : null}
      <Dialog
        open={pendingSection !== null}
        title="This section is not saved"
        {...(pendingSection && unsavedInputMessage ? { description: unsavedInputMessage } : {})}
        onClose={() => setPendingSection(null)}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                const next = pendingSection;
                setPendingSection(null);
                clearUnsavedInput();
                if (next) switchSection(next);
              }}
            >
              Discard and switch
            </Button>
            <Button variant="primary" onClick={() => setPendingSection(null)}>
              Stay and fix
            </Button>
          </div>
        }
      >
        <p className="m-0 text-sm text-text-secondary">
          Switching sections now loses what you typed here since it was last saved.
        </p>
      </Dialog>
      <EditorLayout
        document={document}
        activeSection={activeSection}
        saveStatus={saveStatus}
        onSelectSection={handleSelectSection}
        formBanner={
          document && activeSourceSnapshot?.mode === 'custom' ? (
            <div
              role="status"
              data-slot="custom-mode-form-banner"
              className="sticky top-2 z-10 flex flex-col gap-2 rounded-md border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-warning shadow-sm"
            >
              <p className="m-0 font-medium">
                Custom LaTeX mode is active — edits to these structured fields are saved locally,
                but will not change the compiled PDF or exported .tex until you return to generated
                mode.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setReturnToGeneratedToken((token) => token + 1)}
                >
                  Return to generated mode
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (typeof window === 'undefined') return;
                    const previewTab = window.document.querySelector<HTMLButtonElement>(
                      '[data-workspace-tab-button="preview"]',
                    );
                    if (previewTab && previewTab.offsetParent !== null) {
                      previewTab.click();
                    }
                    const latexDetails = window.document.querySelector<HTMLDetailsElement>(
                      '[data-slot="latex-disclosure"]',
                    );
                    if (latexDetails) {
                      latexDetails.open = true;
                      latexDetails.scrollIntoView({ block: 'nearest' });
                    }
                  }}
                >
                  Compare
                </Button>
              </div>
            </div>
          ) : null
        }
        preview={
          document ? (
            <div className="flex flex-col gap-2.5">
              <InlineTemplateSelector
                selectedTemplateId={document.layout.templateId}
                busy={saving}
                hasCustomSourceOverride={activeSourceSnapshot?.mode === 'custom'}
                warningMessage={templateWarning}
                onSelectTemplate={(nextId) => void handleSelectInlineTemplate(nextId)}
              />
              {activeSourceSnapshot ? (
                <EditorPreviewWorkspace
                  document={document}
                  activeSource={activeSourceSnapshot.activeSource}
                  activeSourceHash={activeSourceSnapshot.activeSourceHash}
                  sourceMode={activeSourceSnapshot.mode}
                  templateId={activeSourceSnapshot.templateId}
                  templateVersion={activeSourceSnapshot.templateVersion}
                  autoCompileTemplateId={pendingAutoCompileTemplateId}
                  onAutoCompileTriggered={() => setPendingAutoCompileTemplateId(null)}
                  onArtifactCompiled={(artifact) => {
                    setCompiledForId(document.id);
                    void runLocalAtsValidation({
                      resume: document,
                      artifact,
                      sourceMode: activeSourceSnapshot.mode,
                    }).then((report) => {
                      setValidationReport(report);
                      setCompiledFit({
                        documentId: document.id,
                        pageCount: report.extractedText?.pageCount ?? null,
                        layoutKey: JSON.stringify(document.layout),
                      });
                    });
                  }}
                  onExported={() => setExportedForId(document.id)}
                />
              ) : null}
              <details
                open
                data-slot="ats-disclosure"
                className="rounded-md border border-border bg-surface shadow-sm"
              >
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-text">
                  ATS check
                </summary>
                <div className="flex flex-col gap-4 px-4 pb-4">
                  <AtsValidationPanel
                    aggregated={validationReport}
                    defaultShowExtractedText={false}
                  />
                  <SuggestionsPanel document={document} />
                </div>
              </details>
              <details
                open
                data-slot="latex-disclosure"
                className="rounded-md border border-border bg-surface shadow-sm"
              >
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-text">
                  LaTeX source
                </summary>
                <div className="px-4 pb-4">
                  <EditorSourceWorkspace
                    key={`${document.id}:${sessionToken}`}
                    document={document}
                    onVersionSaved={() => setVersionListToken((token) => token + 1)}
                    returnToGeneratedToken={returnToGeneratedToken}
                    onActiveSourceChange={setActiveSourceSnapshot}
                    onExported={() => setExportedForId(document.id)}
                  />
                </div>
              </details>
            </div>
          ) : undefined
        }
        sidebarExtras={
          document ? (
            <div className="flex flex-col gap-4">
              {getScopedStatus('design') ? (
                <p role="status" className="m-0 text-xs font-medium text-success">
                  {getScopedStatus('design')}
                </p>
              ) : null}
              <FormattingSettingsForm
                key={`${document.id}:${sessionToken}`}
                layout={document.layout}
                saving={saving}
                sections={listSpacingSections(document)}
                onSaveLayout={(nextLayout) => void handleSaveLayout(nextLayout)}
                pageFit={
                  compiledFit && compiledFit.documentId === document.id
                    ? {
                        pageCount: compiledFit.pageCount,
                        stale: compiledFit.layoutKey !== JSON.stringify(document.layout),
                      }
                    : null
                }
              />
              <div className="flex flex-col gap-4">
                <SectionVisibilityControls
                  document={document}
                  saving={saving}
                  onToggleVisibility={(sectionKey) =>
                    void handleToggleSectionVisibility(sectionKey)
                  }
                />
                <SectionOrderControls
                  document={document}
                  saving={saving}
                  onReorderSections={(nextOrder) => void handleReorderSections(nextOrder)}
                  onApplyRecommendedOrder={(nextOrder, templateName) =>
                    void handleApplyRecommendedSectionOrder(nextOrder, templateName)
                  }
                />
              </div>
            </div>
          ) : null
        }
        contentFooter={
          document ? (
            <details
              data-slot="version-history-disclosure"
              className="rounded-md border border-border bg-surface shadow-sm"
            >
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-text">
                Version history
              </summary>
              <div className="p-2">
                <VersionHistoryPanel
                  key={`${document.id}:${versionListToken}`}
                  document={document}
                  sourceMode={activeSourceSnapshot?.mode ?? 'generated'}
                  onBeforeAction={handleFlushBeforeVersionAction}
                  onRestored={handleVersionRestored}
                />
              </div>
            </details>
          ) : null
        }
        formArea={
          document && activeSection === 'contact' ? (
            <>
              <OptionalRegion>
                <PhotoPanel
                  key={`${document.id}:${sessionToken}:photo`}
                  photo={document.photo}
                  shape={document.layout.photoShape ?? 'circle'}
                  saving={saving}
                  onSavePhoto={(photo) =>
                    void persistPatch(
                      { photo },
                      photo ? 'Saved headshot' : 'Removed headshot',
                      'contact',
                    )
                  }
                  onShapeChange={(photoShape) =>
                    void persistPatch(
                      { layout: { ...document.layout, photoShape } },
                      'Saved headshot shape',
                      'contact',
                    )
                  }
                />
              </OptionalRegion>
              <ContactForm
                key={`${document.id}:${sessionToken}`}
                initialContact={document.contact}
                saving={saving}
                statusMessage={getScopedStatus('contact')}
                errorMessage={errorMessage}
                onSaveContact={(contact) => void handleSaveContact(contact)}
                onDraftChange={(contact) => scheduleAutosave({ contact })}
                onClearStatus={clearPanelStatus}
                onInvalidDraft={handleInvalidDraft}
              />
            </>
          ) : document && activeSection === 'summary' ? (
            <SummaryForm
              key={`${document.id}:${sessionToken}`}
              initialSummary={document.summary}
              saving={saving}
              statusMessage={getScopedStatus('summary')}
              errorMessage={errorMessage}
              onSaveSummary={(summary) => void handleSaveSummary(summary)}
              onDraftChange={(summary) => scheduleAutosave({ summary })}
              onClearStatus={clearPanelStatus}
              onInvalidDraft={handleInvalidDraft}
            />
          ) : document && activeSection === 'experience' ? (
            <ExperienceList
              key={document.id}
              entries={document.experience}
              saving={saving}
              statusMessage={getScopedStatus('experience')}
              errorMessage={errorMessage}
              onAddRole={() =>
                void handleSaveExperience(
                  addExperienceRole(document.experience),
                  'Added experience role',
                )
              }
              onRemoveRole={(id) => void handleRemoveRole(id)}
              onReorderRole={(fromIndex, toIndex) =>
                void handleSaveExperience(
                  reorderEntries(document.experience, fromIndex, toIndex),
                  'Reordered experience roles',
                )
              }
              renderCardBody={(entry) => (
                <div className="flex flex-col gap-3">
                  <ExperienceDetailForm
                    entry={entry}
                    saving={saving}
                    onSaveEntry={(updatedEntry) =>
                      void handleSaveExperience(
                        document.experience.map((item) =>
                          item.id === updatedEntry.id ? updatedEntry : item,
                        ),
                        'Saved experience role',
                      )
                    }
                    onDraftChange={(updatedEntry) =>
                      scheduleAutosave({
                        experience: document.experience.map((item) =>
                          item.id === updatedEntry.id ? updatedEntry : item,
                        ),
                      })
                    }
                  />
                  <ExperienceBulletEditor
                    key={`${entry.id}:${sessionToken}`}
                    entryId={entry.id}
                    initialBullets={entry.bullets}
                    saving={saving}
                    onSaveBullets={(nextBullets) =>
                      void handleSaveExperience(
                        document.experience.map((item) =>
                          item.id === entry.id ? { ...item, bullets: nextBullets } : item,
                        ),
                        'Saved experience bullets',
                      )
                    }
                    onDraftChange={(nextBullets) =>
                      scheduleAutosave({
                        experience: document.experience.map((item) =>
                          item.id === entry.id ? { ...item, bullets: nextBullets } : item,
                        ),
                      })
                    }
                  />
                </div>
              )}
            />
          ) : document && activeSection === 'education' ? (
            <EducationEditor
              key={`${document.id}:${sessionToken}`}
              initialEntries={document.education}
              saving={saving}
              statusMessage={getScopedStatus('education')}
              errorMessage={errorMessage}
              onSaveEducation={(nextEntries) => void handleSaveEducation(nextEntries)}
              onDraftChange={(nextEntries) => scheduleAutosave({ education: nextEntries })}
            />
          ) : document && activeSection === 'skills' ? (
            <SkillsEditor
              key={`${document.id}:${sessionToken}`}
              initialCategories={document.skills}
              saving={saving}
              statusMessage={getScopedStatus('skills')}
              errorMessage={errorMessage}
              onSaveSkills={(nextSkills) => void handleSaveSkills(nextSkills)}
              onDraftChange={(nextSkills) => scheduleAutosave({ skills: nextSkills })}
            />
          ) : document && activeSection === 'projects' ? (
            <ProjectsEditor
              key={`${document.id}:${sessionToken}`}
              initialEntries={document.projects}
              saving={saving}
              statusMessage={getScopedStatus('projects')}
              errorMessage={errorMessage}
              onSaveProjects={(nextProjects) => void handleSaveProjects(nextProjects)}
              onDraftChange={(nextProjects) => scheduleAutosave({ projects: nextProjects })}
            />
          ) : document && activeSection === 'certifications' ? (
            <CertificationsEditor
              key={`${document.id}:${sessionToken}`}
              initialEntries={document.certifications}
              saving={saving}
              statusMessage={getScopedStatus('certifications')}
              errorMessage={errorMessage}
              onSaveCertifications={(nextEntries) => void handleSaveCertifications(nextEntries)}
              onDraftChange={(nextEntries) => scheduleAutosave({ certifications: nextEntries })}
            />
          ) : document && activeSection === 'volunteer' ? (
            <VolunteerEditor
              key={`${document.id}:${sessionToken}`}
              entries={document.volunteer}
              saving={saving}
              statusMessage={getScopedStatus('volunteer')}
              onSaveVolunteer={(nextEntries: VolunteerEntry[]) => {
                void persistPatch(
                  { volunteer: nextEntries },
                  'Saved volunteering & leadership',
                  'volunteer',
                );
              }}
            />
          ) : document &&
            (activeSection === 'achievements' ||
              activeSection === 'languages' ||
              activeSection === 'publications') ? (
            <OptionalSectionEditor
              key={`${document.id}-${activeSection}-${sessionToken}`}
              kind={activeSection}
              initialItems={document[activeSection]}
              saving={saving}
              statusMessage={getScopedStatus(activeSection)}
              errorMessage={errorMessage}
              onSaveItems={(nextItems) => void handleSaveOptionalList(activeSection, nextItems)}
              onDraftChange={(nextItems) => scheduleAutosave({ [activeSection]: nextItems })}
              onAddCustomSection={() => {
                const added = addCustomSectionToList(
                  document.customSections,
                  document.sectionOrder,
                  document.hiddenSections,
                );
                if (!added.createdSection) return;
                void handleSaveCustomSections(
                  added.customSections,
                  added.sectionOrder,
                  added.hiddenSections,
                  'Added custom section',
                  toCustomSectionKey(added.createdSection.id),
                );
              }}
            />
          ) : document && activeSection.startsWith('custom:') ? (
            (() => {
              const targetCustom = document.customSections.find(
                (section) => toCustomSectionKey(section.id) === activeSection,
              );
              if (!targetCustom) {
                return null;
              }
              return (
                <CustomSectionEditor
                  key={`${document.id}-${targetCustom.id}-${sessionToken}`}
                  section={targetCustom}
                  allCustomSections={document.customSections}
                  saving={saving}
                  statusMessage={getScopedStatus(activeSection)}
                  errorMessage={errorMessage}
                  onSaveCustomSections={(nextCustomSections) =>
                    void handleSaveCustomSections(
                      nextCustomSections,
                      document.sectionOrder,
                      document.hiddenSections,
                      'Saved custom section',
                    )
                  }
                  onDraftChange={(nextCustomSections) =>
                    scheduleAutosave({ customSections: nextCustomSections })
                  }
                  onRemoveCustomSection={(customId) => void handleRemoveCustomSection(customId)}
                />
              );
            })()
          ) : (
            <ManualEntryStarter
              resumeId={resumeId}
              document={document}
              loading={loading}
              saving={saving}
              creating={creating}
              statusMessage={getScopedStatus(activeSection)}
              errorMessage={errorMessage}
              onCreateBlank={() => void handleCreateBlankManually()}
              onChangeDocument={(next) => {
                applyLocalEdit(() => next);
                clearPanelStatus();
              }}
              onSaveDocument={(event) => void handleSaveManual(event)}
            />
          )
        }
      />
    </div>
  );
}
