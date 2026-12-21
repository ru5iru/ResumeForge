import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { APP_ROUTES } from '../../app/routePaths';
import type { ResumeDocument } from '../../modules/core';
import { Button, Field, Input, Textarea } from '../ui';

export interface ManualEntryStarterProps {
  readonly resumeId?: string | undefined;
  readonly document: ResumeDocument | null;
  readonly loading?: boolean | undefined;
  readonly saving?: boolean | undefined;
  readonly creating?: boolean | undefined;
  readonly statusMessage?: string | null | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onCreateBlank: () => void;
  readonly onChangeDocument: (next: ResumeDocument) => void;
  readonly onSaveDocument: (event: FormEvent<HTMLFormElement>) => void;
}

/**
 * Direct manual entry editor view using the canonical v1 ResumeDocument schema.
 * Requires no parser, no import text, and no AI.
 */
export function ManualEntryStarter({
  resumeId,
  document,
  loading = false,
  saving = false,
  creating = false,
  statusMessage = null,
  errorMessage = null,
  onCreateBlank,
  onChangeDocument,
  onSaveDocument,
}: ManualEntryStarterProps) {
  if (loading) {
    return (
      <div className="rounded-md border border-border bg-surface p-5">
        <h2 className="mt-0 mb-2 text-lg font-semibold text-text">Editor pane</h2>
        <p role="status" className="m-0 text-sm text-text-muted">
          Loading resume workspace…
        </p>
      </div>
    );
  }

  if (!document) {
    if (resumeId) {
      return (
        <div
          data-slot="resume-not-found"
          className="rounded-md border border-border bg-surface p-6 shadow-sm"
        >
          <h2 className="mt-0 mb-2 text-base font-medium text-text">Resume not found</h2>
          <p className="mt-0 mb-4 text-sm text-text-secondary">
            This resume doesn&apos;t exist or was deleted. Return to your dashboard to open another
            resume or create a new one.
          </p>
          {errorMessage ? (
            <p
              role="alert"
              className="mt-0 mb-3 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
            >
              {errorMessage}
            </p>
          ) : null}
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
        </div>
      );
    }

    return (
      <div className="rounded-md border border-border bg-surface p-6 shadow-sm">
        <h2 className="mt-0 mb-2 text-base font-medium text-text">Manual resume editor</h2>
        <p className="mt-0 mb-4 text-sm text-text-secondary">
          Start with a blank resume and type your details. Nothing needs to be imported.
        </p>
        {errorMessage ? (
          <p
            role="alert"
            className="mt-0 mb-3 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
          >
            {errorMessage}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" loading={creating} onClick={onCreateBlank}>
            Start blank resume manually
          </Button>
          <Link
            to={APP_ROUTES.dashboard}
            className="inline-flex items-center rounded-sm border border-border bg-surface-muted px-3 py-2 text-sm font-medium text-text no-underline hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={onSaveDocument}
      className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-base font-medium text-text">Manual resume editor</h2>
      </div>

      <Field id="manual-title" label="Resume title" required>
        {(controlProps) => (
          <Input
            value={document.title}
            disabled={saving}
            onChange={(e) => onChangeDocument({ ...document, title: e.target.value })}
            {...controlProps}
          />
        )}
      </Field>

      <Field id="manual-fullname" label="Full name">
        {(controlProps) => (
          <Input
            value={document.contact.fullName}
            disabled={saving}
            placeholder="e.g. Alex Example"
            onChange={(e) =>
              onChangeDocument({
                ...document,
                contact: { ...document.contact, fullName: e.target.value },
              })
            }
            {...controlProps}
          />
        )}
      </Field>

      <Field id="manual-email" label="Email">
        {(controlProps) => (
          <Input
            type="email"
            value={document.contact.email ?? ''}
            disabled={saving}
            placeholder="alex@example.invalid"
            onChange={(e) => {
              const nextEmail = e.target.value.trim();
              const nextContact = { ...document.contact };
              if (nextEmail.length > 0) {
                nextContact.email = nextEmail;
              } else {
                delete nextContact.email;
              }
              onChangeDocument({ ...document, contact: nextContact });
            }}
            {...controlProps}
          />
        )}
      </Field>

      <Field id="manual-summary" label="Summary">
        {(controlProps) => (
          <Textarea
            rows={4}
            value={document.summary ?? ''}
            disabled={saving}
            placeholder="Write a concise professional summary…"
            onChange={(e) => {
              const nextSummary = e.target.value;
              const nextDoc = { ...document };
              if (nextSummary.length > 0) {
                nextDoc.summary = nextSummary;
              } else {
                delete nextDoc.summary;
              }
              onChangeDocument(nextDoc);
            }}
            {...controlProps}
          />
        )}
      </Field>

      {errorMessage ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {errorMessage}
        </p>
      ) : null}

      {statusMessage ? (
        <p role="status" className="m-0 text-xs text-success">
          {statusMessage}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={saving}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
