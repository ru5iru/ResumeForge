import { Link } from 'react-router';
import { APP_ROUTES } from '../../app/routePaths';
import type { ResumeDocument } from '../../modules/core';
import { Button } from '../ui';

export interface ResumeListProps {
  readonly resumes: ReadonlyArray<ResumeDocument>;
  readonly loading?: boolean | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly duplicatingId?: string | null | undefined;
  readonly onDuplicate?: ((resume: ResumeDocument) => void) | undefined;
  readonly onRequestDelete?: ((resume: ResumeDocument) => void) | undefined;
  readonly actionStatus?: string | null | undefined;
  readonly actionError?: string | null | undefined;
}

function compareStringsAsc(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function sortResumesForDisplay(resumes: ReadonlyArray<ResumeDocument>): ResumeDocument[] {
  return [...resumes].sort((a, b) => {
    const updatedOrder = compareStringsAsc(b.updatedAt, a.updatedAt);
    if (updatedOrder !== 0) return updatedOrder;
    const createdOrder = compareStringsAsc(b.createdAt, a.createdAt);
    if (createdOrder !== 0) return createdOrder;
    return compareStringsAsc(a.id, b.id);
  });
}

function formatUtcDisplay(isoTimestamp: string): string {
  return isoTimestamp.replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

export function ResumeList({
  resumes,
  loading = false,
  errorMessage = null,
  onRetry,
  duplicatingId = null,
  onDuplicate,
  onRequestDelete,
  actionStatus = null,
  actionError = null,
}: ResumeListProps) {
  if (loading) {
    return (
      <section
        aria-labelledby="resumes-heading"
        className="my-4 rounded-md border border-border bg-surface p-5"
      >
        <h2 id="resumes-heading" className="mt-0 mb-2 text-lg font-semibold text-text">
          Your resumes
        </h2>
        <p role="status" className="m-0 text-sm text-text-muted">
          Loading local resumes…
        </p>
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section
        aria-labelledby="resumes-heading"
        className="my-4 rounded-md border border-danger bg-danger-bg p-5"
      >
        <h2 id="resumes-heading" className="mt-0 mb-2 text-lg font-semibold text-danger">
          Your resumes
        </h2>
        <p role="alert" className="m-0 mb-3 text-sm text-text">
          {errorMessage}
        </p>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry loading
          </Button>
        ) : null}
      </section>
    );
  }

  const sorted = sortResumesForDisplay(resumes);

  return (
    <section
      aria-labelledby="resumes-heading"
      className="my-4 rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="resumes-heading" className="m-0 text-lg font-semibold text-text">
          Your resumes
        </h2>
        <Link
          to={APP_ROUTES.create}
          className="inline-flex items-center rounded-sm bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg no-underline hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          New resume
        </Link>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="mt-0 mb-3 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {actionStatus ? (
        <p
          role="status"
          className="mt-0 mb-3 rounded-sm border border-border bg-surface-muted px-3 py-2 text-sm text-success"
        >
          {actionStatus}
        </p>
      ) : null}

      {sorted.length === 0 ? (
        <div className="rounded-sm border border-dashed border-border bg-surface-muted p-6 text-center">
          <p className="m-0 mb-1 text-base font-semibold text-text">No resumes yet</p>
          <p className="m-0 mb-4 text-sm text-text-muted">
            Create a blank structured resume or import existing text. Everything stays locally in
            your browser.
          </p>
          <Link
            to={APP_ROUTES.create}
            className="inline-flex items-center rounded-sm bg-accent px-4 py-2 text-sm font-medium text-accent-fg no-underline hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Create your first resume
          </Link>
        </div>
      ) : (
        <ul aria-label="Saved resumes" className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
          {sorted.map((resume) => (
            <li
              key={resume.id}
              className="flex flex-col justify-between gap-3 rounded-sm border border-border bg-surface-muted p-4"
            >
              <div>
                <h3 className="m-0 text-base font-semibold text-text">{resume.title}</h3>
                <p className="mt-1 mb-0 text-xs text-text-muted">
                  Revision {resume.revision} · {resume.layout.templateId} · {resume.layout.pageSize}
                </p>
                <p className="mt-1 mb-0 text-xs text-text-muted">
                  Updated{' '}
                  <time dateTime={resume.updatedAt}>{formatUtcDisplay(resume.updatedAt)}</time>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`${APP_ROUTES.editor}/${resume.id}`}
                  className="inline-flex items-center rounded-sm border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text no-underline hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                >
                  Open editor
                </Link>
                {onDuplicate ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Duplicate ${resume.title}`}
                    loading={duplicatingId === resume.id}
                    disabled={duplicatingId !== null && duplicatingId !== resume.id}
                    onClick={() => onDuplicate(resume)}
                  >
                    Duplicate
                  </Button>
                ) : null}
                {onRequestDelete ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${resume.title}`}
                    disabled={duplicatingId !== null}
                    onClick={() => onRequestDelete(resume)}
                  >
                    Delete
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
