import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createEmptyEducationEntry } from '../../modules/core';
import type { EducationEntry } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import {
  educationEntryToFormRow,
  MAX_EDUCATION_ENTRIES,
  validateAndNormalizeEducationRows,
  type EducationFormRow,
  type EducationRowFieldErrors,
} from './educationEditorModel';
import { reorderEntries } from './entryOrderModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { firstErrorMessage, useUnsavedInput, hasTypedChanges } from './unsavedInput';

export interface EducationEditorProps {
  initialEntries: readonly EducationEntry[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveEducation: (entries: EducationEntry[]) => void | Promise<void>;
  onDraftChange?: (entries: EducationEntry[]) => void;
}

export function EducationEditor({
  initialEntries,
  saving,
  statusMessage,
  errorMessage,
  onSaveEducation,
  onDraftChange,
}: EducationEditorProps) {
  const [rows, setRows] = useState<EducationFormRow[]>(() =>
    initialEntries.map(educationEntryToFormRow),
  );
  const [rowErrors, setRowErrors] = useState<Readonly<Record<number, EducationRowFieldErrors>>>({});
  const removal = useRemovalUndo<EducationFormRow[]>(setRows);
  const [initialSnapshot] = useState(() => rows);
  const liveResult = hasTypedChanges(rows, initialSnapshot)
    ? validateAndNormalizeEducationRows(rows)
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
    const validation = validateAndNormalizeEducationRows(rows);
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

  function updateRow(id: string, patch: Partial<EducationFormRow>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function handleAdd() {
    if (rows.length >= MAX_EDUCATION_ENTRIES) {
      return;
    }
    setRows((prev) => [...prev, educationEntryToFormRow(createEmptyEducationEntry())]);
    setRowErrors({});
  }

  function handleRemove(id: string, index: number) {
    removal.remove(`education ${index + 1}`, rows, () => {
      setRows((prev) => prev.filter((row) => row.id !== id));
      setRowErrors({});
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateAndNormalizeEducationRows(rows);
    if (!validation.ok) {
      setRowErrors(validation.rowErrors);
      return;
    }
    setRowErrors({});
    void onSaveEducation(validation.entries);
  }

  return (
    <section
      aria-labelledby="education-editor-heading"
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="education-editor-heading" className="mt-0 mb-1 text-lg font-semibold text-text">
            Education
          </h2>
          <p className="m-0 text-sm text-text-muted">
            Add repeatable education records. Year-only dates are retained without inventing months.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={saving || rows.length >= MAX_EDUCATION_ENTRIES}
          onClick={handleAdd}
        >
          Add education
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
            data-slot="education-empty-state"
            className="rounded-sm border border-dashed border-border bg-surface-muted p-6 text-center"
          >
            <p className="mt-0 mb-1 text-sm font-medium text-text">No education entries added.</p>
            <p className="m-0 text-xs text-text-muted">
              Select &ldquo;Add education&rdquo; to add a degree, diploma, or academic program.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {rows.map((row, index) => {
              const errors = rowErrors[index];
              return (
                <article
                  key={row.id}
                  data-slot="education-card"
                  data-entry-id={row.id}
                  className="flex flex-col gap-3 rounded-md border border-border bg-surface-muted p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold text-text">
                      {row.institution.trim() || `Education ${index + 1}`}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving || index === 0}
                        aria-label={`Move up: education ${index + 1}`}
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
                        aria-label={`Move down: education ${index + 1}`}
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
                        aria-label={`Remove education ${index + 1}`}
                        onClick={() => handleRemove(row.id, index)}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field
                      label="Institution"
                      {...(errors?.institution ? { error: errors.institution } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.institution}
                          disabled={saving}
                          placeholder="e.g. Pacific Institute of Technology"
                          onChange={(event) =>
                            updateRow(row.id, { institution: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>

                    <Field
                      label="Qualification / Degree"
                      {...(errors?.qualification ? { error: errors.qualification } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.qualification}
                          disabled={saving}
                          placeholder="e.g. B.Sc."
                          onChange={(event) =>
                            updateRow(row.id, { qualification: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field
                      label="Field of study"
                      {...(errors?.field ? { error: errors.field } : {})}
                    >
                      {(controlProps) => (
                        <Input
                          value={row.field}
                          disabled={saving}
                          placeholder="e.g. Computer Science"
                          onChange={(event) => updateRow(row.id, { field: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>

                    <Field label="Grade / GPA" {...(errors?.grade ? { error: errors.grade } : {})}>
                      {(controlProps) => (
                        <Input
                          value={row.grade}
                          disabled={saving}
                          placeholder="e.g. 3.9 / 4.0"
                          onChange={(event) => updateRow(row.id, { grade: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Start year" {...(errors?.start ? { error: errors.start } : {})}>
                      {(controlProps) => (
                        <Input
                          value={row.startYear}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="2018"
                          onChange={(event) => updateRow(row.id, { startYear: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>

                    <Field label="Start month" hint="Optional">
                      {(controlProps) => (
                        <Input
                          value={row.startMonth}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="9"
                          onChange={(event) =>
                            updateRow(row.id, { startMonth: event.target.value })
                          }
                          {...controlProps}
                        />
                      )}
                    </Field>

                    <Field label="End year" {...(errors?.end ? { error: errors.end } : {})}>
                      {(controlProps) => (
                        <Input
                          value={row.endYear}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="2022"
                          onChange={(event) => updateRow(row.id, { endYear: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>

                    <Field label="End month" hint="Optional">
                      {(controlProps) => (
                        <Input
                          value={row.endMonth}
                          inputMode="numeric"
                          disabled={saving}
                          placeholder="5"
                          onChange={(event) => updateRow(row.id, { endMonth: event.target.value })}
                          {...controlProps}
                        />
                      )}
                    </Field>
                  </div>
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
            {saving ? 'Saving…' : 'Save education'}
          </Button>
        </div>
      </form>
    </section>
  );
}
