import { useRef, useState, type FormEvent } from 'react';
import type { PageSize } from '../../modules/core';
import { Button, cn, Field, Input } from '../ui';

const MAX_RESUME_TITLE_LENGTH = 200;

export interface CreateResumeFormProps {
  readonly title: string;
  readonly pageSize: PageSize;
  readonly submitting?: boolean | undefined;
  readonly disabled?: boolean | undefined;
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
  disabled = false,
  errorMessage = null,
  onTitleChange,
  onPageSizeChange,
  onSubmit,
  onCancel,
}: CreateResumeFormProps) {
  const isDisabled = submitting || disabled;
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [titleTouched, setTitleTouched] = useState(false);

  const trimmedLength = title.trim().length;
  const titleError =
    trimmedLength > MAX_RESUME_TITLE_LENGTH
      ? `Resume title must be ${MAX_RESUME_TITLE_LENGTH} characters or fewer (currently ${trimmedLength.toLocaleString('en-US')}). Shorten it, for example Senior Systems Engineer.`
      : undefined;
  const showTitleError = titleTouched && titleError !== undefined;
  const showCounter = title.length >= Math.floor(MAX_RESUME_TITLE_LENGTH * 0.8);

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    setTitleTouched(true);
    if (titleError) {
      event.preventDefault();
      titleInputRef.current?.focus();
      return;
    }
    onSubmit(event);
  }

  return (
    <form noValidate onSubmit={handleFormSubmit} className="mt-4 flex flex-col gap-4">
      <Field
        id="create-resume-title"
        label="Resume title (optional)"
        hint={
          showCounter
            ? `${title.length.toLocaleString('en-US')} / ${MAX_RESUME_TITLE_LENGTH} characters. Leave blank to start with 'Untitled Resume'.`
            : "Leave blank to start with 'Untitled Resume'. Nothing is saved until you click Create blank resume."
        }
        {...(showTitleError ? { error: titleError } : {})}
      >
        {(controlProps) => (
          <Input
            ref={titleInputRef}
            value={title}
            disabled={submitting}
            placeholder="Senior Systems Engineer"
            onChange={(event) => {
              onTitleChange(event.target.value);
              if (event.target.value.trim().length > MAX_RESUME_TITLE_LENGTH) {
                setTitleTouched(true);
              }
            }}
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
        <Button type="submit" variant="primary" loading={submitting} disabled={isDisabled}>
          Create blank resume
        </Button>
      </div>
    </form>
  );
}
