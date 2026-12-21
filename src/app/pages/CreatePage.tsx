import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { applyStarterTemplate } from '../../components/dashboard/applyStarterTemplate';
import { createSingleFlightResumeCreator } from '../../components/dashboard/createResumeAction';
import { CreateResumeForm } from '../../components/dashboard/CreateResumeForm';
import { Button } from '../../components/ui';
import {
  DEFAULT_LAYOUT_SETTINGS,
  getLocaleDefaultPageSize,
  type PageSize,
  type TemplateId,
} from '../../modules/core';
import { isBrowserStorageAvailable, resumeRepository } from '../../modules/storage';
import { APP_ROUTES } from '../routePaths';
import { usePageTitle } from '../usePageTitle';

const CARD_CLASSES = 'rounded-md border border-border bg-surface p-4 shadow-sm sm:p-5';

/**
 * Create page (RF-303): a blank-resume form on the left and the other ways to start on the
 * right, stacked on phones. It loads on demand so the first screen stays small (RF-213).
 */
export function CreatePage() {
  usePageTitle('Create resume');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const creatorRef = useRef(createSingleFlightResumeCreator(resumeRepository));
  const [title, setTitle] = useState('');
  const [pageSize, setPageSize] = useState<PageSize>(() => getLocaleDefaultPageSize());
  const [templateId, setTemplateId] = useState<TemplateId>(DEFAULT_LAYOUT_SETTINGS.templateId);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [creatingSample, setCreatingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const storageBlocked = !isBrowserStorageAvailable();

  // Old "/create?import=1" links keep working and land on the Import page.
  if (searchParams.get('import') === '1') {
    return <Navigate to={APP_ROUTES.import} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatorRef.current.isInFlight() || creatingSample) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    const result = await creatorRef.current.submit({ title, pageSize });

    if (result.ok) {
      const outcome = await applyStarterTemplate(result.value, templateId, resumeRepository);
      setSubmitting(false);
      void navigate(`${APP_ROUTES.editor}/${outcome.document.id}`);
    } else {
      setSubmitting(false);
      setErrorMessage(result.error.message);
    }
  }

  async function handleCreateSample() {
    if (creatingSample || submitting) {
      return;
    }
    setCreatingSample(true);
    setSampleError(null);
    const { createSampleResume } = await import('../../components/dashboard/createSampleResume');
    const result = await createSampleResume(resumeRepository);
    setCreatingSample(false);
    if (result.ok) {
      void navigate(`${APP_ROUTES.editor}/${result.value.id}`);
    } else {
      setSampleError(result.error.message);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl min-[1800px]:max-w-7xl flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 id="create-heading" className="m-0 text-2xl font-medium text-text">
          Create resume
        </h1>
        <p className="m-0 text-sm text-text-secondary">Saved only in this browser.</p>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="create-blank-heading"
          data-slot="create-blank-card"
          className={CARD_CLASSES}
        >
          <h2 id="create-blank-heading" className="mt-0 mb-3 text-base font-medium text-text">
            Blank resume
          </h2>
          <CreateResumeForm
            title={title}
            pageSize={pageSize}
            templateId={templateId}
            submitting={submitting}
            disabled={storageBlocked || creatingSample}
            errorMessage={errorMessage}
            onTitleChange={setTitle}
            onPageSizeChange={setPageSize}
            onTemplateChange={setTemplateId}
            onSubmit={(event) => void handleSubmit(event)}
            onCancel={() => void navigate(APP_ROUTES.dashboard)}
          />
        </section>

        <section
          aria-labelledby="create-quick-heading"
          data-slot="create-quick-start"
          className="flex flex-col gap-4"
        >
          <h2 id="create-quick-heading" className="sr-only">
            Other ways to start
          </h2>

          <article className={`${CARD_CLASSES} flex flex-1 flex-col justify-between gap-4`}>
            <div>
              <h3 className="mt-0 mb-1 text-base font-medium text-text">Sample resume</h3>
              <p className="m-0 text-sm text-text-secondary">
                A fully synthetic example to explore the editor, preview and export.
              </p>
              {sampleError ? (
                <p
                  role="alert"
                  className="mt-3 mb-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
                >
                  {sampleError}
                </p>
              ) : null}
            </div>
            <div>
              <Button
                variant="secondary"
                loading={creatingSample}
                disabled={storageBlocked || submitting}
                onClick={() => void handleCreateSample()}
              >
                Try a sample resume
              </Button>
            </div>
          </article>

          <article className={`${CARD_CLASSES} flex flex-1 flex-col justify-between gap-4`}>
            <div>
              <h3 className="mt-0 mb-1 text-base font-medium text-text">Existing resume</h3>
              <p className="m-0 text-sm text-text-secondary">
                Paste text, upload a .txt file or import JSON Resume (.json). You review everything
                before it is saved.
              </p>
            </div>
            <div>
              <Link
                to={APP_ROUTES.import}
                className="rf-interactive inline-flex min-h-11 items-center rounded-sm border border-border-strong bg-surface px-4 text-sm font-medium text-text no-underline shadow-sm hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring sm:min-h-0 sm:h-9"
              >
                Import a resume
              </Link>
            </div>
          </article>
        </section>
      </div>
    </div>
  );
}
