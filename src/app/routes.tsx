import type { FormEvent } from 'react';
import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router';
import {
  CreateResumeForm,
  createSampleResume,
  createSingleFlightResumeCreator,
  DeleteResumeDialog,
  exportSingleResumeBackup,
  RenameResumeDialog,
  ResumeList,
} from '../components/dashboard';
import { OfflineReadinessIndicator, useOfflineReadiness } from '../components/offline';
import type { PageSize, ResumeDocument } from '../modules/core';
import {
  captureResumeBundle,
  isBrowserStorageAvailable,
  restoreResumeBundle,
  resumeRepository,
  type DeletedResumeBundle,
} from '../modules/storage';
import { AppLayout } from './AppLayout';
import { LazyPage } from './LazyPage';
import { clearLastOpenedResumeId } from './lastOpenedResume';
import { APP_ROUTES } from './routePaths';

// Heavy pages load on demand so the first screen stays small (RF-213). All chunks are
// precached by the service worker, so they still open offline.
const ImportPage = lazy(() =>
  import('./pages/ImportPage').then((m) => ({ default: m.ImportPage })),
);
const EditorPage = lazy(() =>
  import('./pages/EditorPage').then((m) => ({ default: m.EditorPage })),
);
const TemplatesPage = lazy(() =>
  import('./pages/TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function DashboardPage() {
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingUndoDelete, setPendingUndoDelete] = useState<DeletedResumeBundle | null>(null);
  const [restoringDeleted, setRestoringDeleted] = useState(false);
  const undoDeleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [renameTarget, setRenameTarget] = useState<ResumeDocument | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [creatingSample, setCreatingSample] = useState(false);
  const navigate = useNavigate();
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { snapshot: offlineSnapshot, retrySetup } = useOfflineReadiness();
  const storageBlocked = !isBrowserStorageAvailable();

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

  const clearUndoDeleteWindow = useCallback(() => {
    if (undoDeleteTimerRef.current !== null) {
      clearTimeout(undoDeleteTimerRef.current);
      undoDeleteTimerRef.current = null;
    }
    setPendingUndoDelete(null);
  }, []);

  useEffect(() => {
    return () => {
      if (undoDeleteTimerRef.current !== null) {
        clearTimeout(undoDeleteTimerRef.current);
      }
    };
  }, []);

  async function handleConfirmDelete(resume: ResumeDocument) {
    if (deleting) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const captured = await captureResumeBundle(resume.id);
    const result = await resumeRepository.delete(resume.id);
    setDeleting(false);

    if (result.ok) {
      clearLastOpenedResumeId(resume.id);
      setDeleteTarget(null);
      setActionError(null);
      setActionStatus(`Deleted resume: ${resume.title}`);
      if (captured.ok) {
        if (undoDeleteTimerRef.current !== null) {
          clearTimeout(undoDeleteTimerRef.current);
        }
        setPendingUndoDelete(captured.value);
        undoDeleteTimerRef.current = setTimeout(() => {
          undoDeleteTimerRef.current = null;
          setPendingUndoDelete(null);
        }, 15_000);
      }
      await loadResumes();
    } else {
      setDeleteError(result.error.message);
    }
  }

  async function handleUndoDelete() {
    if (!pendingUndoDelete || restoringDeleted) {
      return;
    }
    const bundle = pendingUndoDelete;
    setRestoringDeleted(true);
    setActionError(null);
    const restored = await restoreResumeBundle(bundle);
    setRestoringDeleted(false);

    if (restored.ok) {
      clearUndoDeleteWindow();
      setActionStatus(`Restored resume: ${restored.value.title}`);
      await loadResumes();
    } else {
      setActionError(restored.error.message);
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
        undoDeletedTitle={pendingUndoDelete?.resume.title ?? null}
        restoringDeleted={restoringDeleted}
        onUndoDelete={() => void handleUndoDelete()}
        onDismissUndoDelete={clearUndoDeleteWindow}
      />
      {!storageBlocked ? (
        <OfflineReadinessIndicator snapshot={offlineSnapshot} onRetrySetup={retrySetup} />
      ) : null}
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
  const storageBlocked = !isBrowserStorageAvailable();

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
        disabled={storageBlocked}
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
        <Route
          path={APP_ROUTES.import}
          element={
            <LazyPage>
              <ImportPage />
            </LazyPage>
          }
        />
        <Route
          path={APP_ROUTES.editor}
          element={
            <LazyPage>
              <EditorPage />
            </LazyPage>
          }
        />
        <Route
          path={APP_ROUTES.editorWithId}
          element={
            <LazyPage>
              <EditorPage />
            </LazyPage>
          }
        />
        <Route
          path={APP_ROUTES.templates}
          element={
            <LazyPage>
              <TemplatesPage />
            </LazyPage>
          }
        />
        <Route
          path={APP_ROUTES.settings}
          element={
            <LazyPage>
              <SettingsPage />
            </LazyPage>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
