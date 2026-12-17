import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CertificationEntry } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import { reorderEntries } from './entryOrderModel';
import {
  certificationEntryToFormRow,
  createEmptyCertificationRow,
  getSafeCertificationHref,
  MAX_CERTIFICATION_ENTRIES,
  validateAndNormalizeCertificationRows,
  type CertificationFormRow,
  type CertificationRowFieldErrors,
} from './certificationsEditorModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { firstErrorMessage, useUnsavedInput, hasTypedChanges } from './unsavedInput';

export interface CertificationsEditorProps {
  initialEntries: readonly CertificationEntry[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveCertifications: (entries: CertificationEntry[]) => void | Promise<void>;
  onDraftChange?: (entries: CertificationEntry[]) => void;
}

export function CertificationsEditor({
  initialEntries,
  saving,
  statusMessage,
  errorMessage,
  onSaveCertifications,
  onDraftChange,
}: CertificationsEditorProps) {
  const [rows, setRows] = useState<CertificationFormRow[]>(() =>
    initialEntries.map(certificationEntryToFormRow),
  );
  const removal = useRemovalUndo<CertificationFormRow[]>(setRows);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<number, CertificationRowFieldErrors>>>(
    {},
  );
  const [initialSnapshot] = useState(() => rows);
  const liveResult = hasTypedChanges(rows, initialSnapshot)
    ? validateAndNormalizeCertificationRows(rows)
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? firstErrorMessage(liveResult) : null);

  const mountedRef = useRef(false);
  const lastDraftRef = useRef<string>(JSON.stringify(initialEntries));

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!onDraftChange) {
      return;
    }
    const validation = validateAndNormalizeCertificationRows(rows);
    if (!validation.ok) {
      return;
    }
    const serialized = JSON.stringify(validation.entries);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(validation.entries);
  }, [onDraftChange, rows]);

  function updateRow(id: string, patch: Partial<CertificationFormRow>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateAndNormalizeCertificationRows(rows);
    if (!validation.ok) {
      setRowErrors(validation.rowErrors);
      return;
    }
    setRowErrors({});
    void onSaveCertifications(validation.entries);
  }

  return (
    <section
      aria-labelledby="certifications-editor-heading"
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="certifications-editor-heading"
            className="mt-0 mb-1 text-lg font-semibold text-text"
          >
            Certifications
          </h2>
          <p className="m-0 text-sm text-text-muted">
            Add credentials with optional issuer, issued/expiration dates, and verification URLs.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={saving || rows.length >= MAX_CERTIFICATION_ENTRIES}
          onClick={() => {
            setRows((prev) => [...prev, createEmptyCertificationRow()]);
            setRowErrors({});
          }}
        >
          Add certification
        </Button>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <UndoRemovalNotice
          notice={removal.notice}
          onUndo={removal.undo}
          onDismiss={removal.dismiss}
          disabled={saving}
        />
        {rows.length === 0 ? (
          <div
            data-slot="certifications-empty-state"
            className="rounded-sm border border-dashed border-border bg-surface-muted p-6 text-center"
          >
            <p className="mt-0 mb-1 text-sm font-medium text-text">No certifications added yet.</p>
            <p className="m-0 text-xs text-text-muted">
              Select &ldquo;Add certification&rdquo; to add licenses or professional credentials.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {rows.map((row, index) => {
              const errors = rowErrors[index];
              const safeHref = getSafeCertificationHref(row.url);

              return (
                <article
                  key={row.id}
                  data-slot="certification-card"
                  data-entry-id={row.id}
                  className="flex flex-col gap-3 rounded-md border border-border bg-surface-muted p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold text-text">
                      {row.name.trim() || `Certification ${index + 1}`}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving || index === 0}
                        aria-label={`Move up: certification ${index + 1}`}
                        onClick={() => {
                          setRows((prev) => reorderEntries(prev, index, index - 1));
                          setRowErrors({});
                        }}
                      >
                        Move up
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving || index === rows.length - 1}
                        aria-label={`Move down: certification ${index + 1}`}
                        onClick={() => {
                          setRows((prev) => reorderEntries(prev, index, index + 1));
                          setRowErrors({});
                        }}
                      >
                        Move down
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        aria-label={`Remove certification ${index + 1}`}
                        onClick={() =>
                          removal.remove(`certification ${index + 1}`, rows, () => {
                            setRows((prev) => prev.filter((item) => item.id !== row.id));
                            setRowErrors({});
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field
                      label="Credential name"
                      {...(errors?.name ? { error: errors.name } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.name}
                          disabled={saving}
                          placeholder="e.g. Certified Kubernetes Administrator"
                          onChange={(event) => updateRow(row.id, { name: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>

                    <Field
                      label="Issuer"
                      hint="Optional"
                      {...(errors?.issuer ? { error: errors.issuer } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.issuer}
                          disabled={saving}
                          placeholder="e.g. CNCF"
                          onChange={(event) => updateRow(row.id, { issuer: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field
                      label="Issued year"
                      hint="Optional"
                      {...(errors?.issued ? { error: errors.issued } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.issuedYear}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="2024"
                          onChange={(event) =>
                            updateRow(row.id, { issuedYear: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>
                    <Field label="Issued month" hint="Optional">
                      {(controlProps) => (
                        <Input
                          value={row.issuedMonth}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="6"
                          onChange={(event) =>
                            updateRow(row.id, { issuedMonth: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>
                    <Field
                      label="Expires year"
                      hint="Optional"
                      {...(errors?.expires ? { error: errors.expires } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.expiresYear}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="2027"
                          onChange={(event) =>
                            updateRow(row.id, { expiresYear: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>
                    <Field label="Expires month" hint="Optional">
                      {(controlProps) => (
                        <Input
                          value={row.expiresMonth}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="6"
                          onChange={(event) =>
                            updateRow(row.id, { expiresMonth: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>
                  </div>

                  <Field
                    label="Verification URL"
                    hint="Optional (https:// or http://)"
                    {...(errors?.url ? { error: errors.url } : {})}
                  >
                    {(controlProps) => (
                      <Input
                        type="url"
                        value={row.url}
                        disabled={saving}
                        placeholder="https://example.invalid/verify/123"
                        onChange={(event) => updateRow(row.id, { url: event.target.value })}
                        {...controlProps}
                      />
                    )}
                  </Field>

                  {row.url.trim().length > 0 ? (
                    <div className="text-xs">
                      {safeHref ? (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-link-state="active"
                          className="font-medium text-accent underline"
                        >
                          Preview credential link ({safeHref})
                        </a>
                      ) : (
                        <span data-link-state="inactive" className="text-text-muted">
                          Link inactive until URL uses https:// or http://
                        </span>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {errorMessage ? (
          <p
            role="alert"
            className="m-0 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
          >
            {errorMessage}
          </p>
        ) : null}

        {statusMessage ? (
          <p role="status" className="m-0 text-xs font-medium text-success">
            {statusMessage}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save certifications'}
          </Button>
        </div>
      </form>
    </section>
  );
}
