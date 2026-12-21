import { useEffect, useRef } from 'react';
import { focusIfLost } from '../ui/focusIfLost';
import { useState } from 'react';
import { Link } from 'react-router';
import { APP_ROUTES } from '../../app/routePaths';
import type { ResumeDocument } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import {
  filterAndSortResumes,
  formatLocalTimestamp,
  getResumeCardPreview,
  MIN_RESUMES_FOR_FILTERING,
  RESUME_SORT_OPTIONS,
  type ResumeSortKey,
} from './resumeListModel';

export interface ResumeListProps {
  readonly resumes: ReadonlyArray<ResumeDocument>;
  readonly loading?: boolean | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly duplicatingId?: string | null | undefined;
  readonly onDuplicate?: ((resume: ResumeDocument) => void) | undefined;
  readonly onDuplicateAsVariant?: ((resume: ResumeDocument) => void) | undefined;
  readonly onRequestDelete?: ((resume: ResumeDocument) => void) | undefined;
  readonly onRequestRename?: ((resume: ResumeDocument) => void) | undefined;
  readonly onExportBackup?: ((resume: ResumeDocument) => void) | undefined;
  readonly exportingId?: string | null | undefined;
  readonly onCreateSample?: (() => void) | undefined;
  readonly creatingSample?: boolean | undefined;
  readonly actionStatus?: string | null | undefined;
  readonly actionError?: string | null | undefined;
  readonly undoDeletedTitle?: string | null | undefined;
  readonly restoringDeleted?: boolean | undefined;
  readonly onUndoDelete?: (() => void) | undefined;
  readonly onDismissUndoDelete?: (() => void) | undefined;
}

export function ResumeList({
  resumes,
  loading = false,
  errorMessage = null,
  onRetry,
  duplicatingId = null,
  onDuplicate,
  onDuplicateAsVariant,
  onRequestDelete,
  onRequestRename,
  onExportBackup,
  exportingId = null,
  onCreateSample,
  creatingSample = false,
  actionStatus = null,
  actionError = null,
  undoDeletedTitle = null,
  restoringDeleted = false,
  onUndoDelete,
  onDismissUndoDelete,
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

  return (
    <LoadedResumeList
      resumes={resumes}
      duplicatingId={duplicatingId}
      onDuplicate={onDuplicate}
      onDuplicateAsVariant={onDuplicateAsVariant}
      onRequestDelete={onRequestDelete}
      onRequestRename={onRequestRename}
      onExportBackup={onExportBackup}
      exportingId={exportingId}
      onCreateSample={onCreateSample}
      creatingSample={creatingSample}
      actionStatus={actionStatus}
      actionError={actionError}
      undoDeletedTitle={undoDeletedTitle}
      restoringDeleted={restoringDeleted}
      onUndoDelete={onUndoDelete}
      onDismissUndoDelete={onDismissUndoDelete}
    />
  );
}

type LoadedResumeListProps = Pick<
  ResumeListProps,
  | 'resumes'
  | 'duplicatingId'
  | 'onDuplicate'
  | 'onDuplicateAsVariant'
  | 'onRequestDelete'
  | 'onRequestRename'
  | 'onExportBackup'
  | 'exportingId'
  | 'onCreateSample'
  | 'creatingSample'
  | 'actionStatus'
  | 'actionError'
  | 'undoDeletedTitle'
  | 'restoringDeleted'
  | 'onUndoDelete'
  | 'onDismissUndoDelete'
>;

function LoadedResumeList({
  resumes,
  duplicatingId = null,
  onDuplicate,
  onDuplicateAsVariant,
  onRequestDelete,
  onRequestRename,
  onExportBackup,
  exportingId = null,
  onCreateSample,
  creatingSample = false,
  actionStatus = null,
  actionError = null,
  undoDeletedTitle = null,
  restoringDeleted = false,
  onUndoDelete,
  onDismissUndoDelete,
}: LoadedResumeListProps) {
  const undoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!undoDeletedTitle) return;
    return focusIfLost(() => undoRef.current?.querySelector('button'));
  }, [undoDeletedTitle]);

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ResumeSortKey>('updated-desc');
  const sorted = filterAndSortResumes(resumes, query, sort);
  const visibleIds = new Set(sorted.map((r) => r.id));
  const titleById = new Map(sorted.map((r) => [r.id, r.title] as const));
  const variantsByParent = new Map<string, ResumeDocument[]>();
  const topLevel: ResumeDocument[] = [];
  for (const r of sorted) {
    if (r.variantOf && visibleIds.has(r.variantOf)) {
      const list = variantsByParent.get(r.variantOf) ?? [];
      list.push(r);
      variantsByParent.set(r.variantOf, list);
    } else {
      topLevel.push(r);
    }
  }
  const grouped: ResumeDocument[] = [];
  for (const r of topLevel) {
    grouped.push(r);
    const children = variantsByParent.get(r.id);
    if (children) {
      grouped.push(...children);
    }
  }
  const showFilters = resumes.length >= MIN_RESUMES_FOR_FILTERING;
  const filtering = query.trim() !== '';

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
          {resumes.length > 0 ? (
            <span className="rf-folio">
              {filtering
                ? `${sorted.length} of ${resumes.length} shown`
                : `${resumes.length} saved`}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={APP_ROUTES.create}
            className={
              resumes.length > 0
                ? 'rf-interactive inline-flex h-8 items-center rounded-sm bg-accent px-3 text-xs font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover active:bg-accent-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
                : 'rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
            }
          >
            Create resume
          </Link>
          <Link
            to={APP_ROUTES.import}
            className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Import resume
          </Link>
        </div>
      </div>

      {showFilters ? (
        <div className="mb-4 flex flex-wrap items-end gap-3" data-slot="resume-filters">
          <Field label="Search resumes" className="min-w-[14rem] flex-1">
            {(controlProps) => (
              <Input
                {...controlProps}
                type="search"
                value={query}
                placeholder="Search by name"
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
              />
            )}
          </Field>
          <Field label="Sort by">
            {(controlProps) => (
              <select
                {...controlProps}
                value={sort}
                onChange={(event) => setSort(event.target.value as ResumeSortKey)}
                className="rf-interactive h-9 rounded-sm border border-border-strong bg-surface px-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              >
                {RESUME_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="mt-0 mb-4 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {undoDeletedTitle && onUndoDelete ? (
        <div
          ref={undoRef}
          role="status"
          data-slot="undo-delete-resume"
          className="mt-0 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border-strong bg-surface-muted px-3 py-2 text-sm text-text"
        >
          <span>Deleted resume: {undoDeletedTitle}. You can undo this for 15 seconds.</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={restoringDeleted}
              onClick={onUndoDelete}
            >
              Undo delete
            </Button>
            {onDismissUndoDelete ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={restoringDeleted}
                onClick={onDismissUndoDelete}
              >
                Dismiss
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {actionStatus && !undoDeletedTitle ? (
        <p
          role="status"
          className="mt-0 mb-4 rounded-sm border border-border bg-surface-muted px-3 py-2 text-sm text-success"
        >
          {actionStatus}
        </p>
      ) : null}

      {resumes.length === 0 ? (
        <div
          className="rounded-sm border border-dashed border-border-strong bg-surface-muted/60 px-6 py-8"
          data-slot="first-run"
        >
          <p className="m-0 mb-2 text-center text-base font-medium text-text">No resumes yet</p>
          <p className="mx-auto mt-0 mb-6 max-w-md text-center text-sm text-text-secondary">
            Choose how to start. Everything stays locally in your browser.
          </p>
          <div className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-3">
            <Link
              to={APP_ROUTES.create}
              className="rf-interactive inline-flex h-9 items-center rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover active:bg-accent-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              Create your first resume
            </Link>
            <Link
              to={APP_ROUTES.import}
              className="rf-interactive inline-flex h-9 items-center rounded-sm border border-border-strong bg-surface px-4 text-sm font-medium text-text no-underline shadow-sm hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              Import an existing resume
            </Link>
            {onCreateSample ? (
              <Button variant="secondary" loading={creatingSample} onClick={onCreateSample}>
                Try a sample resume
              </Button>
            ) : null}
          </div>
        </div>
      ) : sorted.length === 0 ? (
        <div
          className="rounded-sm border border-dashed border-border-strong bg-surface-muted/60 px-6 py-6 text-center"
          data-slot="no-matches"
        >
          <p role="status" className="m-0 mb-3 text-sm text-text">
            No resumes match &ldquo;{query.trim()}&rdquo;.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
            Clear search
          </Button>
        </div>
      ) : (
        <ul
          aria-label="Saved resumes"
          className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4 min-[2300px]:grid-cols-5"
        >
          {grouped.map((resume) => {
            const isGroupedVariant = Boolean(resume.variantOf && visibleIds.has(resume.variantOf));
            const parentTitle = resume.variantOf ? titleById.get(resume.variantOf) : undefined;
            return (
              <li
                key={resume.id}
                data-resume-id={resume.id}
                {...(resume.variantOf ? { 'data-variant-of': resume.variantOf } : {})}
                className={`flex min-w-0 flex-col justify-between gap-4 rf-interactive rounded-sm border border-border bg-surface-muted/50 p-4 shadow-sm hover:border-accent-border hover:bg-hover-surface hover:shadow-md${isGroupedVariant ? ' border-l-4 border-l-accent/60' : ''}`}
              >
                <div>
                  <h3 className="m-0 text-base font-medium text-text">{resume.title}</h3>
                  {isGroupedVariant ? (
                    <p
                      data-slot="resume-variant-badge"
                      className="mt-1 mb-0 text-xs font-medium text-accent"
                    >
                      Variant{resume.variantLabel ? ` · ${resume.variantLabel}` : ''}
                      {parentTitle ? ` of ${parentTitle}` : ''}
                    </p>
                  ) : null}
                  <p
                    data-slot="resume-card-preview"
                    className="mt-1.5 mb-0 line-clamp-2 text-xs text-text-secondary"
                  >
                    {getResumeCardPreview(resume)}
                  </p>
                  <p className="rf-folio mt-2 mb-0">
                    {resume.layout.templateId} template · {resume.layout.pageSize}
                  </p>
                  <p className="rf-folio mt-1 mb-0">
                    Updated{' '}
                    <time dateTime={resume.updatedAt}>
                      {formatLocalTimestamp(resume.updatedAt)}
                    </time>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Link
                    to={`${APP_ROUTES.editor}/${resume.id}`}
                    className="rf-interactive inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-xs font-medium text-text no-underline shadow-sm hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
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
                  {onDuplicateAsVariant ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Create variant of ${resume.title}`}
                      disabled={duplicatingId !== null}
                      onClick={() => onDuplicateAsVariant(resume)}
                    >
                      Create variant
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
            );
          })}
        </ul>
      )}
    </section>
  );
}
