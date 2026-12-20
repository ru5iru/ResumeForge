import type { FormEvent } from 'react';
import {
  setPendingDeleteUndo,
  usePendingDeleteUndo,
} from '../components/dashboard/pendingDeleteUndo';
import { focusPageHeading } from '../components/ui/focusIfLost';
import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router';
import { CreateResumeForm } from '../components/dashboard/CreateResumeForm';
import { createSingleFlightResumeCreator } from '../components/dashboard/createResumeAction';
import { DeleteResumeDialog } from '../components/dashboard/DeleteResumeDialog';
import { RenameResumeDialog } from '../components/dashboard/RenameResumeDialog';
import { ResumeList } from '../components/dashboard/ResumeList';
import { OfflineReadinessIndicator, useOfflineReadiness } from '../components/offline';
import { Button } from '../components/ui';
import {
  formatLocalTimestamp,
  getLocaleDefaultPageSize,
  type PageSize,
  type ResumeDocument,
} from '../modules/core';
import {
  captureResumeBundle,
  describeBrowserStorageRisk,
  dismissBackupReminder,
  ensurePersistentStorageRequestedOnce,
  evaluateBackupReminder,
  isBrowserStorageAvailable,
  loadBackupReminderDismissedAt,
  loadLastBackupAt,
  restoreResumeBundle,
  resumeRepository,
} from '../modules/storage';
import { AppLayout } from './AppLayout';
import { LazyPage } from './LazyPage';
import { clearLastOpenedResumeId } from './lastOpenedResume';
import { APP_ROUTES } from './routePaths';
import { usePageTitle } from './usePageTitle';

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
  usePageTitle('Dashboard');
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const pendingUndoDelete = usePendingDeleteUndo();
  const [restoringDeleted, setRestoringDeleted] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ResumeDocument | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [creatingSample, setCreatingSample] = useState(false);
  const navigate = useNavigate();
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => loadLastBackupAt());
  const [reminderDismissedAt, setReminderDismissedAt] = useState<string | null>(() =>
    loadBackupReminderDismissedAt(),
  );
  const [persistedStorage, setPersistedStorage] = useState<boolean | null>(null);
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
    const { createSampleResume } = await import('../components/dashboard/createSampleResume');
    const result = await createSampleResume(resumeRepository);
    setCreatingSample(false);
    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setActionError(result.error.message);
    }
  }

  async function handleDuplicateAsVariant(resume: ResumeDocument) {
    if (duplicatingId !== null) {
      return;
    }
    setDuplicatingId(resume.id);
    setActionError(null);
    setActionStatus(null);
    const result = await resumeRepository.duplicate(resume.id, { asVariant: true });
    setDuplicatingId(null);
    if (result.ok) {
      setActionStatus(`Created variant: ${result.value.title}`);
      await loadResumes();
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
    const { exportSingleResumeBackup } =
      await import('../components/dashboard/singleResumeBackupAction');
    const outcome = await exportSingleResumeBackup(resume.id);
    setExportingId(null);
    if (outcome.ok) {
      setLastBackupAt(loadLastBackupAt());
      setActionStatus(`Exported backup of "${resume.title}": ${outcome.filename}`);
    } else {
      setActionError(outcome.message);
    }
  }

  const clearUndoDeleteWindow = useCallback(() => {
    setPendingDeleteUndo(null);
    focusPageHeading();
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
        setPendingDeleteUndo(captured.value);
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

  useEffect(() => {
    if (storageBlocked || typeof navigator === 'undefined' || !navigator.storage?.persisted) {
      return;
    }
    let active = true;
    void navigator.storage
      .persisted()
      .then((granted) => {
        if (active) setPersistedStorage(granted);
      })
      .catch(() => {
        if (active) setPersistedStorage(null);
      });
    return () => {
      active = false;
    };
  }, [storageBlocked]);

  const backupReminder = evaluateBackupReminder({
    resumeCount: resumes.length,
    lastBackupAt,
    dismissedAt: reminderDismissedAt,
  });

  useEffect(() => {
    if (!storageBlocked && resumes.length > 0) {
      void ensurePersistentStorageRequestedOnce();
    }
  }, [storageBlocked, resumes.length]);

  function handleDismissBackupReminder() {
    const now = new Date().toISOString();
    dismissBackupReminder(now);
    setReminderDismissedAt(now);
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="m-0 text-xl font-medium tracking-[-0.015em] text-text">ResumeForge</h1>
        <p className="m-0 text-xs text-text-secondary">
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
        onDuplicateAsVariant={(resume) => void handleDuplicateAsVariant(resume)}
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
      {!storageBlocked && backupReminder.show ? (
        <div
          role="status"
          data-slot="backup-reminder-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-text"
        >
          <p className="m-0">
            {backupReminder.reason === 'stale'
              ? 'It has been over 30 days since your last backup.'
              : 'Your resumes are saved only in this browser and have never been backed up.'}{' '}
            {describeBrowserStorageRisk()}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={APP_ROUTES.settings}
              className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              Export backup in Settings
            </Link>
            <Button type="button" variant="ghost" size="sm" onClick={handleDismissBackupReminder}>
              Dismiss reminder
            </Button>
          </div>
        </div>
      ) : null}

      {!storageBlocked ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <section
            aria-label="Data safety status"
            data-slot="dashboard-data-safety"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-4 py-3 text-xs text-text-secondary shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span data-slot="dashboard-persistence-status">
                <strong className="font-medium text-text">Persistent storage:</strong>{' '}
                {persistedStorage === true
                  ? 'Protected'
                  : persistedStorage === false
                    ? 'Not guaranteed (browser may clear data when space is low)'
                    : 'Status unavailable'}
              </span>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span data-slot="dashboard-last-backup">
                <strong className="font-medium text-text">Last backup:</strong>{' '}
                {lastBackupAt ? formatLocalTimestamp(lastBackupAt) : 'Never backed up'}
              </span>
            </div>
            <Link to={APP_ROUTES.settings} className="font-medium text-accent underline">
              Backup &amp; storage settings
            </Link>
          </section>

          <OfflineReadinessIndicator snapshot={offlineSnapshot} onRetrySetup={retrySetup} />
        </div>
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
  usePageTitle('Create resume');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const creatorRef = useRef(createSingleFlightResumeCreator(resumeRepository));
  const [title, setTitle] = useState('');
  const [pageSize, setPageSize] = useState<PageSize>(() => getLocaleDefaultPageSize());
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
      className="mx-auto w-full max-w-xl rounded-md border border-border bg-surface p-6 shadow-sm"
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
  usePageTitle('Page not found');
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
