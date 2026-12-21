import { useEffect, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  acceptAllUnambiguous,
  commitReviewedImport,
  countAcceptedReviewFields,
  createInitialReviewState,
  ImportReviewScreen,
  RawResumeInput,
  readLocalTxtFile,
  TxtFileUpload,
  validateRawResumeText,
  type ImportReviewState,
} from '../../components/import';
import { createBeforeUnloadGuard } from '../../components/editor/editorAutosaveBridge';
import { clearUnsavedInput, useUnsavedInput } from '../../components/editor/unsavedInput';
import { Button, Dialog } from '../../components/ui';
import { parseResume } from '../../modules/parser';
import { isBrowserStorageAvailable, resumeRepository } from '../../modules/storage';
import { registerUpdateActivity } from '../../modules/offline';
import { APP_ROUTES } from '../routePaths';
import { registerUnsavedNavigationGuard } from '../unsavedNavigationGuard';
import { usePageTitle } from '../usePageTitle';

export function ImportPage() {
  usePageTitle('Import resume');
  const navigate = useNavigate();
  const [rawResumeText, setRawResumeText] = useState('');
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [reviewState, setReviewState] = useState<ImportReviewState | null>(null);
  const [committingReview, setCommittingReview] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [confirmEmptyImportOpen, setConfirmEmptyImportOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const storageBlocked = !isBrowserStorageAvailable();

  // A review exists only in memory, so leaving it has to be a deliberate choice (RF-253).
  const reviewing = reviewState !== null;
  useUnsavedInput(
    reviewing ? 'Your import review has not been saved as a resume yet.' : null,
    'page',
  );
  useEffect(() => {
    if (!reviewing) return;
    const unsaved = {
      hasUnsavedChanges: () => true,
      flushSave: () => Promise.resolve(false),
    };
    const detachNavigation = registerUnsavedNavigationGuard({
      ...unsaved,
      discardChanges: clearUnsavedInput,
    });
    const detachUpdate = registerUpdateActivity('import-review', unsaved);
    const detachUnload = createBeforeUnloadGuard(() => true);
    return () => {
      detachNavigation();
      detachUpdate();
      detachUnload();
    };
  }, [reviewing]);

  async function handleJsonResumeFile(file: File) {
    setJsonError(null);
    setParseError(null);
    setUploadError(null);
    try {
      const text = await file.text();
      const { parseJsonResumeToReport } = await import('../../modules/parser/jsonResumeImporter');
      const result = parseJsonResumeToReport(text);
      if (!result.ok) {
        setJsonError(result.error);
        return;
      }
      setReviewState(createInitialReviewState(result.report));
    } catch {
      setJsonError('Could not read the selected JSON Resume file.');
    }
  }

  async function handleDroppedFile(file: File) {
    if (file.name.toLowerCase().endsWith('.json')) {
      await handleJsonResumeFile(file);
      return;
    }
    const result = await readLocalTxtFile(file);
    if (result.ok) {
      setRawResumeText(result.text);
      setUploadedFilename(result.filename);
      setUploadError(null);
      setParseError(null);
    } else {
      setUploadError(result.message);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDraggingFile) {
      setIsDraggingFile(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingFile(false);
    if (committingReview) {
      return;
    }
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleDroppedFile(file);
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

  async function performCommitReview() {
    if (!reviewState || committingReview) {
      return;
    }
    setConfirmEmptyImportOpen(false);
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

  function handleCommitReview() {
    if (!reviewState || committingReview) {
      return;
    }
    if (countAcceptedReviewFields(reviewState) === 0) {
      setConfirmEmptyImportOpen(true);
      return;
    }
    void performCommitReview();
  }

  return (
    <section
      aria-labelledby="import-heading"
      className="mx-auto w-full max-w-[1760px] rounded-md border border-border bg-surface p-5 shadow-sm"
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
        {!reviewState ? (
          <>
            <h2 id="raw-input-heading" className="mt-0 mb-2 text-base font-medium text-text">
              Paste existing plain text
            </h2>
            <p className="mt-0 mb-4 text-sm text-text-secondary">
              Nothing leaves this device while the text is read and sorted into sections.
            </p>
          </>
        ) : (
          <span id="raw-input-heading" className="sr-only">
            Review imported text
          </span>
        )}
        {reviewState ? (
          <ImportReviewScreen
            state={reviewState}
            committing={committingReview || storageBlocked}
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
          <div
            data-slot="import-dropzone"
            data-dragging={isDraggingFile ? 'true' : 'false'}
            onDragEnter={handleDragOver}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={
              isDraggingFile
                ? 'rounded-md border-2 border-dashed border-accent bg-surface-muted p-4 transition-colors'
                : 'rounded-md border-2 border-transparent transition-colors'
            }
          >
            {isDraggingFile ? (
              <p className="mt-0 mb-3 text-xs font-medium text-accent">
                Drop your .txt file here to load it into the text box.
              </p>
            ) : null}
            <TxtFileUpload
              disabled={committingReview}
              loadedFilename={uploadedFilename}
              errorMessage={uploadError}
              onLoaded={(text, filename) => {
                setRawResumeText(text);
                setUploadedFilename(filename);
                setUploadError(null);
                setJsonError(null);
                setParseError(null);
              }}
              onError={(message) => {
                setUploadError(message);
              }}
            />
            <div
              data-slot="json-resume-upload"
              className="mb-4 rounded-sm border border-border bg-surface-muted/40 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label
                    htmlFor="json-resume-file-input"
                    className="block text-xs font-medium text-text"
                  >
                    Import JSON Resume (.json)
                  </label>
                  <p className="mt-0.5 mb-0 text-xs text-text-muted">
                    Schema 1.0.0 — maps into the review screen below and lists any unrecognized
                    fields.
                  </p>
                </div>
                <input
                  id="json-resume-file-input"
                  type="file"
                  accept=".json,application/json"
                  disabled={committingReview}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      void handleJsonResumeFile(file);
                    }
                    event.target.value = '';
                  }}
                  className="text-xs text-text-secondary file:mr-2 file:cursor-pointer file:rounded-sm file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-text"
                />
              </div>
              {jsonError ? (
                <p role="alert" className="mt-2 mb-0 text-xs text-danger">
                  {jsonError}
                </p>
              ) : null}
            </div>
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
          </div>
        )}
      </section>

      <Dialog
        open={confirmEmptyImportOpen}
        onClose={() => setConfirmEmptyImportOpen(false)}
        title="Create an empty resume?"
        description="No fields have been accepted from your imported text yet."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirmEmptyImportOpen(false)}>
              Go back to review
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={committingReview}
              onClick={() => void performCommitReview()}
            >
              Create empty resume
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm text-text-secondary">
          If you continue now, the new resume will be saved with no contact details or sections. Go
          back to accept fields, or create an empty resume anyway.
        </p>
      </Dialog>
    </section>
  );
}
