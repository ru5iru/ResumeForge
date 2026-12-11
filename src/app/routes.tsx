import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import sample from '../../fixtures/sample-resume.tex?raw';
import {
  CreateResumeForm,
  createSingleFlightResumeCreator,
  DeleteResumeDialog,
  ResumeList,
} from '../components/dashboard';
import { OfflineReadinessIndicator } from '../components/offline';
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
  reorderEntries,
  SectionOrderControls,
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
import { Button, Dialog, Field, Input } from '../components/ui';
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
import { useEditorStore } from '../modules/editor';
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
  type StorageHealthResult,
  type StorageQuotaEstimate,
  type UpdateResumePatch,
} from '../modules/storage';
import { AppLayout } from './AppLayout';
import { APP_ROUTES } from './routePaths';

function DashboardPage() {
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [resumeTitle, setResumeTitle] = useState('');
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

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

  async function handleConfirmDelete(resume: ResumeDocument) {
    if (deleting) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const result = await resumeRepository.delete(resume.id);
    setDeleting(false);

    if (result.ok) {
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

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = resumeTitle.trim();
    if (!trimmed) {
      setTitleError('Enter a resume title before continuing.');
      titleInputRef.current?.focus();
      return;
    }
    setTitleError(undefined);
    setSavedTitle(trimmed);
    setDialogOpen(false);
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header>
        <p className="rf-folio mt-0 mb-2">Local-first resume workbench</p>
        <h1 className="m-0 text-3xl font-medium tracking-[-0.015em] text-text">ResumeForge</h1>
        <p className="mt-2 mb-0 text-sm text-text-secondary">
          Browser-local structured and LaTeX resume authoring
        </p>
      </header>
      <OfflineReadinessIndicator
        snapshot={{
          isOnline,
          precacheStatus: 'ready',
          completedAssets: 1,
          totalAssets: 1,
          offlineReady: true,
        }}
      />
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
        actionStatus={actionStatus}
        actionError={actionError}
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
      <section
        aria-labelledby="workspace-overview-heading"
        className="rounded-md border border-border bg-surface p-6 shadow-sm"
      >
        <h2 id="workspace-overview-heading" className="mt-0 mb-2 text-base font-medium text-text">
          Local workspace capabilities
        </h2>
        <p className="m-0 text-sm text-text-secondary">
          Author structured resumes or edit custom LaTeX directly, compile and preview PDFs locally,
          run deterministic ATS technical readability checks, and export .tex, .pdf, or JSON backups
          without any cloud backend.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link
            to={APP_ROUTES.create}
            className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Create or import resume
          </Link>
          <Link
            to={APP_ROUTES.templates}
            className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Browse templates
          </Link>
          <Link
            to={APP_ROUTES.settings}
            className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Backup &amp; storage settings
          </Link>
          <Button variant="ghost" size="sm" onClick={() => setDialogOpen(true)}>
            New resume dialog
          </Button>
          {savedTitle ? (
            <p role="status" className="m-0 text-sm font-medium text-success">
              Draft title ready: {savedTitle}
            </p>
          ) : null}
        </div>
      </section>
      <section
        aria-labelledby="fixture"
        className="rounded-md border border-border bg-surface p-6 shadow-sm"
      >
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="fixture" className="m-0 text-base font-medium text-text">
            LaTeX proof-of-concept fixture
          </h2>
          <span className="rf-folio">sample-resume.tex</span>
        </div>
        <p className="mt-0 mb-4 text-sm text-text-secondary">
          Synthetic example for testing compilation and text extraction. No personal data is used.
        </p>
        <pre
          tabIndex={0}
          className="m-0 overflow-x-auto whitespace-pre-wrap break-words rounded-sm border border-border bg-surface-muted/60 p-4 font-mono text-xs leading-relaxed text-text"
        >
          {sample}
        </pre>
      </section>
      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setTitleError(undefined);
        }}
        title="Create draft title"
        description="Verify keyboard navigation, label association, focus restoration, and error states."
        initialFocusRef={titleInputRef}
      >
        <form noValidate onSubmit={handleSave} className="flex flex-col gap-4">
          <Field
            label="Resume title"
            hint="Stored locally in memory for this starter preview."
            required
            {...(titleError ? { error: titleError } : {})}
          >
            {(controlProps) => (
              <Input
                ref={titleInputRef}
                value={resumeTitle}
                onChange={(event) => {
                  setResumeTitle(event.target.value);
                  if (titleError) setTitleError(undefined);
                }}
                placeholder="e.g. Senior Backend Engineer"
                {...controlProps}
              />
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDialogOpen(false);
                setTitleError(undefined);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save title
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function CreatePage() {
  const navigate = useNavigate();
  const creatorRef = useRef(createSingleFlightResumeCreator(resumeRepository));
  const [title, setTitle] = useState('');
  const [pageSize, setPageSize] = useState<PageSize>('A4');
  const [rawResumeText, setRawResumeText] = useState('');
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<ImportReviewState | null>(null);
  const [committingReview, setCommittingReview] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
      aria-labelledby="create-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="create-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Create resume
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Start from a blank structured resume locally in IndexedDB, or import plain text below for
        deterministic parsing and review.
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
      <hr className="my-6 border-border" />
      <section aria-labelledby="raw-input-heading">
        <h2 id="raw-input-heading" className="mt-0 mb-2 text-base font-medium text-text">
          Or paste existing plain text
        </h2>
        <p className="mt-0 mb-4 text-sm text-text-secondary">
          Prepare raw text locally for deterministic parsing and review before creating a resume.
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
              disabled={submitting}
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
              <Button variant="secondary" disabled={submitting} onClick={handleParseRawText}>
                Parse and review text
              </Button>
            </div>
          </>
        )}
      </section>
    </section>
  );
}

function EditorPage() {
  const { resumeId } = useParams();
  const navigate = useNavigate();
  const creatorRef = useRef(createSingleFlightResumeCreator(resumeRepository));
  const activeResumeId = useEditorStore((state) => state.activeResumeId);
  const storeDocument = useEditorStore((state) => state.document);
  const canonicalRevision = useEditorStore((state) => state.canonicalRevision);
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
  const [activeSourceSnapshot, setActiveSourceSnapshot] = useState<ActiveSourceSnapshot | null>(
    null,
  );
  const [validationReport, setValidationReport] = useState<AggregatedValidationReport | null>(null);
  const [templateWarning, setTemplateWarning] = useState<string | null>(null);
  const [pendingAutoCompileTemplateId, setPendingAutoCompileTemplateId] =
    useState<TemplateId | null>(null);

  useEffect(() => {
    if (!resumeId) {
      return () => {
        useEditorStore.getState().resetSession();
      };
    }

    let active = true;
    void resumeRepository.get(resumeId).then((result) => {
      if (!active) return;
      if (result.ok) {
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
  }, [resumeId]);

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
    });
    autosaveRef.current = controller;
    const detachFlush = controller.attachNavigationFlush();
    const detachUnload = createBeforeUnloadGuard(
      () => useEditorStore.getState().isDirty || useEditorStore.getState().saveStatus === 'saving',
    );

    return () => {
      detachUnload();
      detachFlush();
      controller.dispose();
      if (autosaveRef.current === controller) {
        autosaveRef.current = null;
      }
    };
    // Re-initialize autosave lifecycle only when active document ID changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);

  async function persistPatch(patch: UpdateResumePatch, messagePrefix: string) {
    if (!document || saving) {
      return null;
    }
    const token = sessionToken;
    lastPatchRef.current = patch;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, patch);

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      autosaveRef.current?.syncRevision(result.value.revision);
      setStatusMessage(`${messagePrefix} (revision ${result.value.revision})`);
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
      useEditorStore.getState().openResume(result.value);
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
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      contact,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved contact (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveSummary(summary: string | undefined) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      summary,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(
        summary === undefined
          ? `Excluded blank summary (revision ${result.value.revision})`
          : `Saved summary (revision ${result.value.revision})`,
      );
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveExperience(nextEntries: ExperienceEntry[], messagePrefix: string) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      experience: nextEntries,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`${messagePrefix} (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveEducation(nextEntries: EducationEntry[]) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      education: nextEntries,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved education (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveSkills(nextSkills: SkillCategory[]) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      skills: nextSkills,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved skills (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveProjects(nextProjects: ProjectEntry[]) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      projects: nextProjects,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved projects (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveCertifications(nextCertifications: CertificationEntry[]) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      certifications: nextCertifications,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved certifications (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveOptionalList(kind: OptionalListSectionKind, nextItems: BulletItem[]) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const patch =
      kind === 'achievements'
        ? { achievements: nextItems }
        : kind === 'languages'
          ? { languages: nextItems }
          : { publications: nextItems };
    const result = await resumeRepository.update(document.id, expectedRevision, patch);

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved ${kind} (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveCustomSections(
    nextCustomSections: CustomSection[],
    nextSectionOrder: SectionKey[],
    nextHiddenSections: SectionKey[],
    messagePrefix: string,
    selectSection?: SectionKey,
  ) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      customSections: nextCustomSections,
      sectionOrder: nextSectionOrder,
      hiddenSections: nextHiddenSections,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      if (selectSection) {
        setActiveSection(selectSection);
      }
      setStatusMessage(`${messagePrefix} (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleToggleSectionVisibility(sectionKey: SectionKey) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const nextHidden = toggleSectionVisibility(document.hiddenSections, sectionKey);
    const result = await resumeRepository.update(document.id, expectedRevision, {
      hiddenSections: nextHidden,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Updated section visibility (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleReorderSections(nextSectionOrder: SectionKey[]) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      sectionOrder: nextSectionOrder,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Updated section order (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  async function handleSaveLayout(nextLayout: LayoutSettings) {
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      layout: nextLayout,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved formatting settings (revision ${result.value.revision})`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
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

    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      layout: evaluation.nextLayout,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Applied ${nextTemplateId} template (revision ${result.value.revision})`);
      setPendingAutoCompileTemplateId(nextTemplateId);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setTemplateWarning(result.error.message);
    }
  }

  async function handleSaveManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!document || saving) {
      return;
    }
    const token = sessionToken;
    useEditorStore.getState().markSaving(token);
    setActionError(null);
    setStatusMessage(null);
    const expectedRevision = canonicalRevision ?? document.revision;
    const result = await resumeRepository.update(document.id, expectedRevision, {
      title: document.title,
      contact: document.contact,
      summary: document.summary,
    });

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, token);
      setStatusMessage(`Saved revision ${result.value.revision}`);
    } else {
      useEditorStore.getState().applySaveError(result.error, token);
      setActionError(result.error.message);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="mt-0 mb-1 text-2xl font-medium text-text">Resume editor</h1>
          <p className="m-0 text-sm text-text-secondary">
            {resumeId
              ? `Active resume workspace: ${resumeId}`
              : 'Create or edit a structured resume manually using the canonical local schema.'}
          </p>
        </div>
        {document ? <span className="rf-folio">{document.title}</span> : null}
      </header>
      {document ? (
        <EditorAutosaveBar
          document={document}
          saveStatus={isDirty && saveStatus === 'idle' ? 'dirty' : saveStatus}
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
        canonicalRevision={canonicalRevision}
        activeSection={activeSection}
        saveStatus={saveStatus}
        onSelectSection={setActiveSection}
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
              <AtsValidationPanel aggregated={validationReport} defaultShowExtractedText={false} />
              <EditorSourceWorkspace
                document={document}
                onActiveSourceChange={setActiveSourceSnapshot}
              />
            </div>
          ) : undefined
        }
        sidebarExtras={
          document ? (
            <div className="flex flex-col gap-4">
              <FormattingSettingsForm
                key={`${document.id}-${document.revision}`}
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
        formArea={
          document && activeSection === 'contact' ? (
            <ContactForm
              key={`${document.id}:${document.revision}`}
              initialContact={document.contact}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveContact={(contact) => void handleSaveContact(contact)}
            />
          ) : document && activeSection === 'summary' ? (
            <SummaryForm
              key={`${document.id}:${document.revision}`}
              initialSummary={document.summary}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveSummary={(summary) => void handleSaveSummary(summary)}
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
              onRemoveRole={(id) =>
                void handleSaveExperience(
                  removeExperienceRoleById(document.experience, id),
                  'Removed experience role',
                )
              }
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
                  />
                  <ExperienceBulletEditor
                    key={`${entry.id}-${entry.bullets.map((b) => b.id).join(',')}`}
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
                  />
                </div>
              )}
            />
          ) : document && activeSection === 'education' ? (
            <EducationEditor
              key={document.id}
              initialEntries={document.education}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveEducation={(nextEntries) => void handleSaveEducation(nextEntries)}
            />
          ) : document && activeSection === 'skills' ? (
            <SkillsEditor
              key={document.id}
              initialCategories={document.skills}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveSkills={(nextSkills) => void handleSaveSkills(nextSkills)}
            />
          ) : document && activeSection === 'projects' ? (
            <ProjectsEditor
              key={document.id}
              initialEntries={document.projects}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveProjects={(nextProjects) => void handleSaveProjects(nextProjects)}
            />
          ) : document && activeSection === 'certifications' ? (
            <CertificationsEditor
              key={document.id}
              initialEntries={document.certifications}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveCertifications={(nextEntries) => void handleSaveCertifications(nextEntries)}
            />
          ) : document &&
            (activeSection === 'achievements' ||
              activeSection === 'languages' ||
              activeSection === 'publications') ? (
            <OptionalSectionEditor
              key={`${document.id}-${activeSection}`}
              kind={activeSection}
              initialItems={document[activeSection]}
              saving={saving}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSaveItems={(nextItems) => void handleSaveOptionalList(activeSection, nextItems)}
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
                  key={`${document.id}-${targetCustom.id}`}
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
                  onRemoveCustomSection={(customId) => {
                    const removed = removeCustomSectionFromList(
                      document.customSections,
                      document.sectionOrder,
                      document.hiddenSections,
                      customId,
                    );
                    void handleSaveCustomSections(
                      removed.customSections,
                      removed.sectionOrder,
                      removed.hiddenSections,
                      'Removed custom section',
                      'achievements',
                    );
                  }}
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
        <Route path={APP_ROUTES.editor} element={<EditorPage />} />
        <Route path={APP_ROUTES.editorWithId} element={<EditorPage />} />
        <Route path={APP_ROUTES.templates} element={<TemplatesPage />} />
        <Route path={APP_ROUTES.settings} element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
