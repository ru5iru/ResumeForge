import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router';
import {
  CreateResumeForm,
  createSingleFlightResumeCreator,
  DeleteResumeDialog,
  exportSingleResumeBackup,
  createSampleResume,
  RenameResumeDialog,
  ResumeList,
} from '../components/dashboard';
import { VersionHistoryPanel } from '../components/history';
import { OfflineReadinessIndicator, useOfflineReadiness } from '../components/offline';
import {
  addCustomSectionToList,
  addExperienceRole,
  CertificationsEditor,
  ContactForm,
  createBeforeUnloadGuard,
  CustomSectionEditor,
  EditorAutosaveBar,
  EditorLayout,
  EducationEditor,
  ExperienceBulletEditor,
  ExperienceDetailForm,
  ExperienceList,
  FormattingSettingsForm,
  ManualEntryStarter,
  OptionalSectionEditor,
  ProjectsEditor,
  removeCustomSectionFromList,
  removeExperienceRoleById,
  restoreCustomSectionToList,
  restoreExperienceRole,
  reorderEntries,
  SectionOrderControls,
  UndoRemovalNotice,
  SectionVisibilityControls,
  SkillsEditor,
  SummaryForm,
  toggleSectionVisibility,
  triggerJsonDraftDownload,
  type OptionalListSectionKind,
} from '../components/editor';
import {
  acceptAllUnambiguous,
  commitReviewedImport,
  createInitialReviewState,
  ImportReviewScreen,
  RawResumeInput,
  TxtFileUpload,
  validateRawResumeText,
  type ImportReviewState,
} from '../components/import';
import { EditorPreviewWorkspace } from '../components/preview';
import { EditorSourceWorkspace, type ActiveSourceSnapshot } from '../components/source';
import { SettingsWorkspace } from '../components/storage';
import {
  evaluateTemplateSelection,
  InlineTemplateSelector,
  TemplateGallery,
} from '../components/templates';
import { AtsValidationPanel, runLocalAtsValidation } from '../components/validation';
import { Button } from '../components/ui';
import { toCustomSectionKey } from '../modules/core';
import type {
  BulletItem,
  CertificationEntry,
  Contact,
  CustomSection,
  EducationEntry,
  ExperienceEntry,
  LayoutSettings,
  PageSize,
  ProjectEntry,
  ResumeDocument,
  SectionKey,
  SkillCategory,
  TemplateId,
} from '../modules/core';
import type { EditorSectionId } from '../modules/editor';
import { useEditorStore } from '../modules/editor';
import { registerUpdateActivity } from '../modules/offline';
import { parseResume } from '../modules/parser';
import type { AggregatedValidationReport } from '../modules/validation';
import {
  checkStorageHealth,
  createAutosaveService,
  getStorageQuotaEstimate,
  resolveConflictByDuplicate,
  resolveConflictByReload,
  resumeRepository,
  type AutosaveController,
  type AutosaveStatus,
  type StorageHealthResult,
  type StorageQuotaEstimate,
  type UpdateResumePatch,
} from '../modules/storage';
import { AppLayout } from './AppLayout';
import {
  clearLastOpenedResumeId,
  loadLastOpenedResumeId,
  saveLastOpenedResumeId,
} from './lastOpenedResume';
import { APP_ROUTES } from './routePaths';

function DashboardPage() {
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<ResumeDocument | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [creatingSample, setCreatingSample] = useState(false);
  const navigate = useNavigate();
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { snapshot: offlineSnapshot, retrySetup } = useOfflineReadiness();

  const loadResumes = useCallback(async () => {
    setLoadingResumes(true);
    setListError(null);
    const result = await resumeRepository.list();
    if (result.ok) {
      setResumes(result.value);
    } else {
      setListError(result.error.message);
    }
    setLoadingResumes(false);
  }, []);

  async function handleDuplicate(resume: ResumeDocument) {
    if (duplicatingId !== null) {
      return;
    }
    setDuplicatingId(resume.id);
    setActionError(null);
    setActionStatus(null);
    const result = await resumeRepository.duplicate(resume.id);
    setDuplicatingId(null);

    if (result.ok) {
      setActionStatus(`Created copy: ${result.value.title}`);
      await loadResumes();
    } else {
      setActionError(result.error.message);
    }
  }

  async function handleConfirmRename(title: string) {
    if (!renameTarget || renaming) {
      return;
    }
    setRenaming(true);
    setRenameError(null);
    const result = await resumeRepository.update(renameTarget.id, renameTarget.revision, { title });
    setRenaming(false);

    if (result.ok) {
      setRenameTarget(null);
      setActionError(null);
      setActionStatus(`Renamed resume to: ${result.value.title}`);
      await loadResumes();
    } else {
      setRenameError(result.error.message);
      if (result.error.kind === 'conflict') {
        // Another tab changed it: refresh so a retry uses the latest revision.
        const latest = await resumeRepository.get(renameTarget.id);
        if (latest.ok) setRenameTarget(latest.value);
        await loadResumes();
      }
    }
  }

  async function handleCreateSample() {
    if (creatingSample) {
      return;
    }
    setCreatingSample(true);
    setActionError(null);
    setActionStatus(null);
    const result = await createSampleResume(resumeRepository);
    setCreatingSample(false);
    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setActionError(result.error.message);
    }
  }

  async function handleExportBackup(resume: ResumeDocument) {
    if (exportingId !== null) {
      return;
    }
    setExportingId(resume.id);
    setActionError(null);
    setActionStatus(null);
    const outcome = await exportSingleResumeBackup(resume.id);
    setExportingId(null);
    if (outcome.ok) {
      setActionStatus(`Exported backup of "${resume.title}": ${outcome.filename}`);
    } else {
      setActionError(outcome.message);
    }
  }

  async function handleConfirmDelete(resume: ResumeDocument) {
    if (deleting) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const result = await resumeRepository.delete(resume.id);
    setDeleting(false);

    if (result.ok) {
      clearLastOpenedResumeId(resume.id);
      setDeleteTarget(null);
      setActionError(null);
      setActionStatus(`Deleted resume: ${resume.title}`);
      await loadResumes();
    } else {
      setDeleteError(result.error.message);
    }
  }

  useEffect(() => {
    let active = true;
    void resumeRepository.list().then((result) => {
      if (!active) return;
      if (result.ok) {
        setResumes(result.value);
        setListError(null);
      } else {
        setListError(result.error.message);
      }
      setLoadingResumes(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header>
        <p className="rf-folio mt-0 mb-2">Local-first resume workbench</p>
        <h1 className="m-0 text-3xl font-medium tracking-[-0.015em] text-text">ResumeForge</h1>
        <p className="mt-2 mb-0 text-sm text-text-secondary">
          Browser-local structured and LaTeX resume authoring
        </p>
      </header>
      <ResumeList
        resumes={resumes}
        loading={loadingResumes}
        errorMessage={listError}
        onRetry={() => void loadResumes()}
        duplicatingId={duplicatingId}
        onDuplicate={(resume) => void handleDuplicate(resume)}
        onRequestDelete={(resume) => {
          setDeleteError(null);
          setDeleteTarget(resume);
        }}
        onRequestRename={(resume) => {
          setRenameError(null);
          setRenameTarget(resume);
        }}
        onExportBackup={(resume) => void handleExportBackup(resume)}
        exportingId={exportingId}
        onCreateSample={() => void handleCreateSample()}
        creatingSample={creatingSample}
        actionStatus={actionStatus}
        actionError={actionError}
      />
      <OfflineReadinessIndicator snapshot={offlineSnapshot} onRetrySetup={retrySetup} />
      <RenameResumeDialog
        currentTitle={renameTarget ? renameTarget.title : null}
        renaming={renaming}
        errorMessage={renameError}
        onCancel={() => {
          setRenameTarget(null);
          setRenameError(null);
        }}
        onConfirm={(title) => void handleConfirmRename(title)}
      />
      <DeleteResumeDialog
        resume={deleteTarget}
        deleting={deleting}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={(resume) => void handleConfirmDelete(resume)}
      />
    </div>
  );
}

function CreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const creatorRef = useRef(createSingleFlightResumeCreator(resumeRepository));
  const [title, setTitle] = useState('');
  const [pageSize, setPageSize] = useState<PageSize>('A4');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Old "/create?import=1" links keep working and land on the Import page.
  if (searchParams.get('import') === '1') {
    return <Navigate to={APP_ROUTES.import} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatorRef.current.isInFlight()) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    const result = await creatorRef.current.submit({ title, pageSize });
    setSubmitting(false);

    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setErrorMessage(result.error.message);
    }
  }

  return (
    <section
      aria-labelledby="create-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="create-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Create resume
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Start a blank resume. It is saved only in this browser.
      </p>
      <CreateResumeForm
        title={title}
        pageSize={pageSize}
        submitting={submitting}
        errorMessage={errorMessage}
        onTitleChange={setTitle}
        onPageSizeChange={setPageSize}
        onSubmit={(event) => void handleSubmit(event)}
        onCancel={() => void navigate(APP_ROUTES.dashboard)}
      />
      <p className="mt-6 mb-0 text-sm text-text-secondary" data-slot="create-import-hint">
        Already have a resume?{' '}
        <Link to={APP_ROUTES.import} className="text-accent underline">
          Import it from text
        </Link>
        .
      </p>
    </section>
  );
}

function ImportPage() {
  const navigate = useNavigate();
  const [rawResumeText, setRawResumeText] = useState('');
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<ImportReviewState | null>(null);
  const [committingReview, setCommittingReview] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);

  function handleParseRawText() {
    const validation = validateRawResumeText(rawResumeText);
    if (!validation.ok) {
      setParseError(validation.message);
      return;
    }
    setParseError(null);
    setCommitError(null);
    const report = parseResume(rawResumeText);
    setReviewState(createInitialReviewState(report));
  }

  async function handleCommitReview() {
    if (!reviewState || committingReview) {
      return;
    }
    setCommittingReview(true);
    setCommitError(null);
    const result = await commitReviewedImport(reviewState, resumeRepository);
    setCommittingReview(false);

    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setCommitError(result.error.message);
    }
  }

  return (
    <section
      aria-labelledby="import-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="import-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Import a resume
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Paste or upload the plain text of an existing resume. You review what was found before
        anything is saved. Starting fresh instead?{' '}
        <Link to={APP_ROUTES.create} className="text-accent underline">
          Create a blank resume
        </Link>
        .
      </p>
      <section aria-labelledby="raw-input-heading" data-slot="import-section">
        <h2 id="raw-input-heading" className="mt-0 mb-2 text-base font-medium text-text">
          Paste existing plain text
        </h2>
        <p className="mt-0 mb-4 text-sm text-text-secondary">
          Nothing leaves this device while the text is read and sorted into sections.
        </p>
        {reviewState ? (
          <ImportReviewScreen
            state={reviewState}
            committing={committingReview}
            errorMessage={commitError}
            onChangeState={setReviewState}
            onAcceptUnambiguous={() =>
              setReviewState((prev) => (prev ? acceptAllUnambiguous(prev) : null))
            }
            onCommit={() => void handleCommitReview()}
            onBack={() => {
              setReviewState(null);
              setCommitError(null);
            }}
          />
        ) : (
          <>
            <TxtFileUpload
              disabled={committingReview}
              loadedFilename={uploadedFilename}
              errorMessage={uploadError}
              onLoaded={(text, filename) => {
                setRawResumeText(text);
                setUploadedFilename(filename);
                setUploadError(null);
                setParseError(null);
              }}
              onError={(message) => {
                setUploadError(message);
              }}
            />
            <RawResumeInput
              value={rawResumeText}
              onChange={(nextText) => {
                setRawResumeText(nextText);
                if (uploadError) setUploadError(null);
                if (parseError) setParseError(null);
              }}
              onClear={() => {
                setRawResumeText('');
                setUploadedFilename(null);
                setUploadError(null);
                setParseError(null);
              }}
            />
            {parseError ? (
              <p
                role="alert"
                className="mt-2 mb-0 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
              >
                {parseError}
              </p>
            ) : null}
            <div className="mt-3 flex justify-end">
              <Button variant="secondary" disabled={committingReview} onClick={handleParseRawText}>
                Parse and review text
              </Button>
            </div>
          </>
        )}
      </section>
    </section>
  );
}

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

function EditorPage() {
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

  const [loadResult, setLoadResult] = useState<{
    readonly forId: string | null;
    readonly error: string | null;
  }>({ forId: null, error: null });
  const [creating, setCreating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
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
        });
      }
    });

    return () => {
      active = false;
    };
  }, [navigate, resumeId]);

  const loading = Boolean(resumeId) && loadResult.forId !== resumeId;
  const document = resumeId && activeResumeId === resumeId ? storeDocument : null;
  const saving = saveStatus === 'saving';
  const errorMessage =
    actionError ??
    saveError?.message ??
    (resumeId && loadResult.forId === resumeId ? loadResult.error : null);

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
      },
      onStateChange: (state) => {
        setAutosaveStatus(state.status);
        const currentToken = useEditorStore.getState().sessionToken;
        if (state.status === 'error' && state.error) {
          useEditorStore.getState().applySaveError(state.error, currentToken);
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
        useEditorStore.getState().saveStatus === 'saving',
      flushSave: async () => {
        const flushed = await controller.flush();
        return flushed === null || flushed.ok;
      },
    });
    const detachUnload = createBeforeUnloadGuard(
      () =>
        controller.getState().hasPendingChanges ||
        useEditorStore.getState().isDirty ||
        useEditorStore.getState().saveStatus === 'saving',
    );

    return () => {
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
    autosaveRef.current?.schedule(patch);
  }, []);

  const handleSelectSection = useCallback(
    (nextSection: EditorSectionId) => {
      if (autosaveRef.current?.getState().hasPendingChanges) {
        void autosaveRef.current.flush();
      }
      setActiveSection(nextSection);
    },
    [setActiveSection],
  );

  async function persistPatch(patch: UpdateResumePatch, messagePrefix: string) {
    if (!document || saving) {
      return null;
    }
    const token = sessionToken;
    lastPatchRef.current = patch;
    setActionError(null);
    setStatusMessage(null);

    if (autosaveRef.current?.getState().hasPendingChanges) {
      const flushResult = await autosaveRef.current.flush();
      if (flushResult && !flushResult.ok) {
        return null;
      }
    }

    useEditorStore.getState().markSaving(token);
    const latestRevision = useEditorStore.getState().canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, latestRevision, patch);

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      autosaveRef.current?.syncRevision(result.value.revision);
      setStatusMessage(messagePrefix);
      return result.value;
    }

    useEditorStore.getState().applySaveError(result.error, token);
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
      setStatusMessage(`Reloaded latest revision ${result.value.revision}`);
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
    await persistPatch({ contact }, 'Saved contact');
  }

  async function handleSaveSummary(summary: string | undefined) {
    await persistPatch(
      { summary },
      summary === undefined ? 'Excluded blank summary' : 'Saved summary',
    );
  }

  async function handleSaveExperience(nextEntries: ExperienceEntry[], messagePrefix: string) {
    return persistPatch({ experience: nextEntries }, messagePrefix);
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
    await persistPatch({ education: nextEntries }, 'Saved education');
  }

  async function handleSaveSkills(nextSkills: SkillCategory[]) {
    await persistPatch({ skills: nextSkills }, 'Saved skills');
  }

  async function handleSaveProjects(nextProjects: ProjectEntry[]) {
    await persistPatch({ projects: nextProjects }, 'Saved projects');
  }

  async function handleSaveCertifications(nextCertifications: CertificationEntry[]) {
    await persistPatch({ certifications: nextCertifications }, 'Saved certifications');
  }

  async function handleSaveOptionalList(kind: OptionalListSectionKind, nextItems: BulletItem[]) {
    const patch =
      kind === 'achievements'
        ? { achievements: nextItems }
        : kind === 'languages'
          ? { languages: nextItems }
          : { publications: nextItems };
    await persistPatch(patch, `Saved ${kind}`);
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
    );
    if (saved && selectSection) {
      setActiveSection(selectSection);
    }
    return saved;
  }

  async function handleToggleSectionVisibility(sectionKey: SectionKey) {
    if (!document) return;
    const nextHidden = toggleSectionVisibility(document.hiddenSections, sectionKey);
    await persistPatch({ hiddenSections: nextHidden }, 'Updated section visibility');
  }

  async function handleReorderSections(nextSectionOrder: SectionKey[]) {
    await persistPatch({ sectionOrder: nextSectionOrder }, 'Updated section order');
  }

  async function handleSaveLayout(nextLayout: LayoutSettings) {
    await persistPatch({ layout: nextLayout }, 'Saved formatting settings');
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

    const saved = await persistPatch(
      { layout: evaluation.nextLayout },
      `Applied ${nextTemplateId} template`,
    );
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
    setStatusMessage('Restored a saved version');
  }

  async function handleConfirmRename(title: string) {
    if (!document || renaming) {
      return;
    }
    setRenaming(true);
    setRenameError(null);
    const saved = await persistPatch({ title }, 'Renamed');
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

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="mt-0 mb-1 text-2xl font-medium text-text">Resume editor</h1>
          <p className="m-0 text-sm text-text-secondary">
            {document
              ? `Editing “${document.title}”`
              : resumeId
                ? 'Opening your resume…'
                : 'Create a resume, or open one from the Dashboard.'}
          </p>
        </div>
        {document ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rf-folio" data-slot="editor-resume-title">
              {document.title}
            </span>
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Rename ${document.title}`}
              onClick={() => {
                setRenameError(null);
                setRenameOpen(true);
              }}
            >
              Rename
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={exportingBackup}
              aria-label={`Export backup of ${document.title}`}
              onClick={() => void handleExportBackup()}
            >
              Export backup
            </Button>
          </div>
        ) : null}
      </header>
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
          onRetrySave={() => void handleRetrySave()}
          onExportDraft={() => {
            triggerJsonDraftDownload(document);
            setStatusMessage('Exported latest local draft (JSON)');
          }}
          onReloadLatest={() => void handleReloadLatestFromConflict()}
          onSaveAsDuplicate={() => void handleSaveDuplicateFromConflict()}
          onDismissConflict={() => setConflictErrorMessage(null)}
        />
      ) : null}
      <EditorLayout
        document={document}
        activeSection={activeSection}
        saveStatus={saveStatus}
        onSelectSection={handleSelectSection}
        preview={
          document ? (
            <div className="flex flex-col gap-4">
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
                    void runLocalAtsValidation({
                      resume: document,
                      artifact,
                      sourceMode: activeSourceSnapshot.mode,
                    }).then((report) => setValidationReport(report));
                  }}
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
                <AtsValidationPanel
                  aggregated={validationReport}
                  defaultShowExtractedText={false}
                />
              </details>
              <details
                open
                data-slot="latex-disclosure"
                className="rounded-md border border-border bg-surface shadow-sm"
              >
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-text">
                  LaTeX source
                </summary>
                <EditorSourceWorkspace
                  document={document}
                  onActiveSourceChange={setActiveSourceSnapshot}
                />
              </details>
            </div>
          ) : undefined
        }
        sidebarExtras={
          document ? (
            <div className="flex flex-col gap-4">
              {statusMessage ? (
                <p role="status" className="m-0 text-xs font-medium text-success">
                  {statusMessage}
                </p>
              ) : null}
              <FormattingSettingsForm
                key={`${document.id}:${sessionToken}`}
                layout={document.layout}
                saving={saving}
                onSaveLayout={(nextLayout) => void handleSaveLayout(nextLayout)}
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
                  key={document.id}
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
            <ContactForm
              key={`${document.id}:${sessionToken}`}
              initialContact={document.contact}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveContact={(contact) => void handleSaveContact(contact)}
              onDraftChange={(contact) => scheduleAutosave({ contact })}
            />
          ) : document && activeSection === 'summary' ? (
            <SummaryForm
              key={`${document.id}:${sessionToken}`}
              initialSummary={document.summary}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveSummary={(summary) => void handleSaveSummary(summary)}
              onDraftChange={(summary) => scheduleAutosave({ summary })}
            />
          ) : document && activeSection === 'experience' ? (
            <ExperienceList
              key={document.id}
              entries={document.experience}
              saving={saving}
              statusMessage={statusMessage}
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
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveEducation={(nextEntries) => void handleSaveEducation(nextEntries)}
              onDraftChange={(nextEntries) => scheduleAutosave({ education: nextEntries })}
            />
          ) : document && activeSection === 'skills' ? (
            <SkillsEditor
              key={`${document.id}:${sessionToken}`}
              initialCategories={document.skills}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveSkills={(nextSkills) => void handleSaveSkills(nextSkills)}
              onDraftChange={(nextSkills) => scheduleAutosave({ skills: nextSkills })}
            />
          ) : document && activeSection === 'projects' ? (
            <ProjectsEditor
              key={`${document.id}:${sessionToken}`}
              initialEntries={document.projects}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveProjects={(nextProjects) => void handleSaveProjects(nextProjects)}
              onDraftChange={(nextProjects) => scheduleAutosave({ projects: nextProjects })}
            />
          ) : document && activeSection === 'certifications' ? (
            <CertificationsEditor
              key={`${document.id}:${sessionToken}`}
              initialEntries={document.certifications}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveCertifications={(nextEntries) => void handleSaveCertifications(nextEntries)}
              onDraftChange={(nextEntries) => scheduleAutosave({ certifications: nextEntries })}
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
              statusMessage={statusMessage}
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
                  statusMessage={statusMessage}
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
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onCreateBlank={() => void handleCreateBlankManually()}
              onChangeDocument={(next) => {
                applyLocalEdit(() => next);
                if (statusMessage) setStatusMessage(null);
              }}
              onSaveDocument={(event) => void handleSaveManual(event)}
            />
          )
        }
      />
    </div>
  );
}

function TemplatesPage() {
  const activeDocument = useEditorStore((state) => state.document);
  const canonicalRevision = useEditorStore((state) => state.canonicalRevision);
  const sessionToken = useEditorStore((state) => state.sessionToken);
  const [previewSelectedId, setPreviewSelectedId] = useState<TemplateId>('classic');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  const selectedTemplateId = activeDocument?.layout.templateId ?? previewSelectedId;

  async function handleSelectTemplate(templateId: TemplateId) {
    setWarningMessage(null);
    setStatusMessage(null);

    if (!activeDocument) {
      setPreviewSelectedId(templateId);
      setStatusMessage(`Previewing ${templateId} template. Open a resume in the editor to apply.`);
      return;
    }

    const evaluation = evaluateTemplateSelection(activeDocument, templateId);
    if (evaluation.kind === 'error') {
      setWarningMessage(evaluation.message);
      return;
    }
    if (evaluation.kind === 'requires_custom_source_confirmation') {
      setWarningMessage(evaluation.reason);
      return;
    }

    setBusy(true);
    const expectedRevision = canonicalRevision ?? activeDocument.revision;
    const result = await resumeRepository.update(activeDocument.id, expectedRevision, {
      layout: evaluation.nextLayout,
    });
    setBusy(false);

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, sessionToken);
      setStatusMessage(
        `Applied ${templateId} template to "${result.value.title}" without altering resume content.`,
      );
    } else {
      setWarningMessage(result.error.message);
    }
  }

  return (
    <section
      aria-labelledby="templates-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="templates-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Templates
      </h1>
      <p className="mt-0 mb-6 text-sm text-text-secondary">
        Classic, Modern, Professional, and Academic single-column ATS-oriented LaTeX templates.
        Selecting a template updates layout metadata only and never mutates resume facts or
        overrides custom source silently.
      </p>
      {statusMessage ? (
        <div className="mt-0 mb-3 flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="m-0 text-xs font-medium text-success">
            {statusMessage}
          </p>
          {activeDocument ? (
            <Link
              to={`${APP_ROUTES.editor}/${activeDocument.id}`}
              className="text-xs font-medium text-accent underline-offset-4 hover:underline"
            >
              Return to editor
            </Link>
          ) : null}
        </div>
      ) : null}
      <TemplateGallery
        selectedTemplateId={selectedTemplateId}
        busy={busy}
        warningMessage={warningMessage}
        onSelectTemplate={(id) => void handleSelectTemplate(id)}
      />
    </section>
  );
}

function SettingsPage() {
  const location = useLocation();
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('simulateError') === '1') {
    throw new Error('Simulated render failure for synthetic-pii@example.invalid (555-0199)');
  }

  const [storageHealth, setStorageHealth] = useState<StorageHealthResult | null>(null);

  useEffect(() => {
    let active = true;
    void checkStorageHealth().then((result) => {
      if (active) setStorageHealth(result);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      aria-labelledby="settings-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="settings-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Settings
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Manage local IndexedDB backup/restore, offline readiness, persistent storage, and clear-data
        controls. No data leaves your browser.
      </p>
      <div className="flex items-center gap-2 rounded-sm border border-border bg-surface-muted/60 px-4 py-3 text-sm">
        <span
          aria-hidden="true"
          className={
            storageHealth === null
              ? 'h-2 w-2 shrink-0 rounded-xs bg-text-muted'
              : storageHealth.ok
                ? 'h-2 w-2 shrink-0 rounded-xs bg-success'
                : 'h-2 w-2 shrink-0 rounded-xs bg-danger'
          }
        />
        <p role="status" className="m-0 text-text tabular-nums">
          {storageHealth === null
            ? 'Checking local IndexedDB storage…'
            : storageHealth.ok
              ? `IndexedDB ready · ${storageHealth.stores.length} object stores`
              : `Storage unavailable: ${storageHealth.message}`}
        </p>
      </div>
      <SettingsWorkspace />
    </section>
  );
}

function NotFoundPage() {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="mx-auto w-full max-w-3xl rounded-md border border-danger/40 bg-danger-bg p-6"
    >
      <h1 id="not-found-heading" className="mt-0 mb-2 text-2xl font-medium text-danger">
        Page not found
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        The requested route does not exist in ResumeForge. Return to the dashboard to continue
        working locally.
      </p>
      <Link
        to={APP_ROUTES.dashboard}
        className="rf-interactive inline-flex h-9 items-center rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        Back to Dashboard
      </Link>
    </section>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path={APP_ROUTES.dashboard} element={<DashboardPage />} />
        <Route path={APP_ROUTES.create} element={<CreatePage />} />
        <Route path={APP_ROUTES.import} element={<ImportPage />} />
        <Route path={APP_ROUTES.editor} element={<EditorPage />} />
        <Route path={APP_ROUTES.editorWithId} element={<EditorPage />} />
        <Route path={APP_ROUTES.templates} element={<TemplatesPage />} />
        <Route path={APP_ROUTES.settings} element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
