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
  readonly onRequestRename?: ((resume: ResumeDocument) => void) | undefined;
  readonly onExportBackup?: ((resume: ResumeDocument) => void) | undefined;
  readonly exportingId?: string | null | undefined;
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
  onRequestRename,
  onExportBackup,
  exportingId = null,
  actionStatus = null,
  actionError = null,
}: ResumeListProps) {
  if (loading) {
    return (
      <section
        aria-labelledby="resumes-heading"
        className="rounded-md border border-border bg-surface p-6 shadow-sm"
      >
        <h2 id="resumes-heading" className="mt-0 mb-2 text-lg font-medium text-text">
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
        className="rounded-md border border-danger/40 bg-danger-bg p-6"
      >
        <h2 id="resumes-heading" className="mt-0 mb-2 text-lg font-medium text-danger">
          Your resumes
        </h2>
        <p role="alert" className="m-0 mb-4 text-sm text-text">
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
      className="rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2 id="resumes-heading" className="m-0 text-lg font-medium text-text">
            Your resumes
          </h2>
          {sorted.length > 0 ? <span className="rf-folio">{sorted.length} saved</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={APP_ROUTES.create}
            className={
              sorted.length > 0
                ? 'rf-interactive inline-flex h-8 items-center rounded-sm bg-accent px-3 text-xs font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
                : 'rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
            }
          >
            New resume
          </Link>
          <Link
            to={APP_ROUTES.templates}
            className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Templates
          </Link>
          <Link
            to={APP_ROUTES.settings}
            className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Settings
          </Link>
        </div>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="mt-0 mb-4 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {actionStatus ? (
        <p
          role="status"
          className="mt-0 mb-4 rounded-sm border border-border bg-surface-muted px-3 py-2 text-sm text-success"
        >
          {actionStatus}
        </p>
      ) : null}

      {sorted.length === 0 ? (
        <div className="rounded-sm border border-dashed border-border-strong bg-surface-muted/60 px-6 py-8 text-center">
          <p className="m-0 mb-2 text-base font-medium text-text">No resumes yet</p>
          <p className="mx-auto mt-0 mb-6 max-w-md text-sm text-text-secondary">
            Create a blank structured resume or import existing text. Everything stays locally in
            your browser.
          </p>
          <Link
            to={APP_ROUTES.create}
            className="rf-interactive inline-flex h-9 items-center rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Create your first resume
          </Link>
        </div>
      ) : (
        <ul aria-label="Saved resumes" className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {sorted.map((resume) => (
            <li
              key={resume.id}
              className="flex flex-col justify-between gap-4 rounded-sm border border-border bg-surface-muted/50 p-4"
            >
              <div>
                <h3 className="m-0 text-base font-medium text-text">{resume.title}</h3>
                <p className="rf-folio mt-2 mb-0">
                  Revision {resume.revision} · {resume.layout.templateId} · {resume.layout.pageSize}
                </p>
                <p className="rf-folio mt-1 mb-0">
                  Updated{' '}
                  <time dateTime={resume.updatedAt}>{formatUtcDisplay(resume.updatedAt)}</time>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <Link
                  to={`${APP_ROUTES.editor}/${resume.id}`}
                  className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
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
                {onRequestRename ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Rename ${resume.title}`}
                    disabled={duplicatingId !== null}
                    onClick={() => onRequestRename(resume)}
                  >
                    Rename
                  </Button>
                ) : null}
                {onExportBackup ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Export backup of ${resume.title}`}
                    loading={exportingId === resume.id}
                    disabled={exportingId !== null && exportingId !== resume.id}
                    onClick={() => onExportBackup(resume)}
                  >
                    Export backup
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
