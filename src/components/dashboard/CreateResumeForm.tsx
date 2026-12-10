import type { FormEvent } from 'react';
import type { PageSize } from '../../modules/core';
import { Button, cn, Field, Input } from '../ui';

export interface CreateResumeFormProps {
  readonly title: string;
  readonly pageSize: PageSize;
  readonly submitting?: boolean | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onTitleChange: (title: string) => void;
  readonly onPageSizeChange: (pageSize: PageSize) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  readonly onCancel: () => void;
}

export function CreateResumeForm({
  title,
  pageSize,
  submitting = false,
  errorMessage = null,
  onTitleChange,
  onPageSizeChange,
  onSubmit,
  onCancel,
}: CreateResumeFormProps) {
  return (
    <form noValidate onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
      <Field
        id="create-resume-title"
        label="Resume title (optional)"
        hint="Leave blank to start with 'Untitled Resume'. Nothing is saved until you click Create blank resume."
      >
        {(controlProps) => (
          <Input
            value={title}
            disabled={submitting}
            placeholder="Senior Systems Engineer"
            onChange={(event) => onTitleChange(event.target.value)}
            {...controlProps}
          />
        )}
      </Field>

      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-medium text-text">Page size</legend>
        <div className="flex flex-wrap gap-3">
          {(['A4', 'Letter'] as const).map((size) => {
            const checked = pageSize === size;
            return (
              <label
                key={size}
                className={cn(
                  'rf-interactive inline-flex h-9 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm',
                  checked
                    ? 'border-accent bg-accent-subtle text-accent'
                    : 'border-border-strong bg-surface text-text hover:bg-surface-muted',
                )}
              >
                <input
                  type="radio"
                  name="pageSize"
                  value={size}
                  checked={checked}
                  disabled={submitting}
                  onChange={() => onPageSizeChange(size)}
                  className="accent-accent"
                />
                <span className="font-medium">{size}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
        <Button variant="secondary" disabled={submitting} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          Create blank resume
        </Button>
      </div>
    </form>
  );
}
