import { useRef, useState, type FormEvent } from 'react';
import type { PageSize, TemplateId } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { templatePreviewUrl } from '../templates/templatePreviewUrl';
import { Button, cn, Field, Input } from '../ui';

const MAX_RESUME_TITLE_LENGTH = 200;

export interface CreateResumeFormProps {
  readonly title: string;
  readonly pageSize: PageSize;
  /** When both template props are given, a starter template choice with a compact preview is shown. */
  readonly templateId?: TemplateId | undefined;
  readonly onTemplateChange?: ((templateId: TemplateId) => void) | undefined;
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
  templateId,
  onTemplateChange,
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
  const templates = defaultTemplateRegistry.list();
  const selectedTemplate =
    templateId !== undefined && onTemplateChange !== undefined
      ? templates.find((meta) => meta.id === templateId)
      : undefined;
  const [failedPreviewId, setFailedPreviewId] = useState<TemplateId | null>(null);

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
    <form noValidate onSubmit={handleFormSubmit} className="flex flex-col gap-4">
      <Field
        id="create-resume-title"
        label="Resume title (optional)"
        hint={
          showCounter
            ? `${title.length.toLocaleString('en-US')} / ${MAX_RESUME_TITLE_LENGTH} characters. Leave blank for 'Untitled Resume'.`
            : "Leave blank for 'Untitled Resume'."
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
                    : 'border-border-strong bg-surface text-text hover:bg-hover-surface',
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

      {selectedTemplate ? (
        <fieldset className="m-0 border-0 p-0" data-slot="create-template-choice">
          <legend className="mb-2 text-sm font-medium text-text">Starting template</legend>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((meta) => {
              const checked = meta.id === selectedTemplate.id;
              return (
                <label
                  key={meta.id}
                  className={cn(
                    'rf-interactive inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 text-sm sm:min-h-8',
                    checked
                      ? 'border-accent bg-accent-subtle text-accent'
                      : 'border-border-strong bg-surface text-text hover:bg-hover-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="starterTemplate"
                    value={meta.id}
                    checked={checked}
                    disabled={submitting}
                    onChange={() => onTemplateChange?.(meta.id)}
                    className="accent-accent"
                  />
                  <span className="font-medium">{meta.name}</span>
                </label>
              );
            })}
          </div>
          <div
            data-slot="create-template-preview"
            className="mt-2.5 flex items-start gap-3 rounded-md border border-border bg-surface-muted/60 p-2.5"
          >
            {failedPreviewId === selectedTemplate.id ? null : (
              <img
                key={selectedTemplate.id}
                src={templatePreviewUrl(selectedTemplate.id)}
                alt=""
                width={84}
                height={119}
                loading="lazy"
                decoding="async"
                onError={() => setFailedPreviewId(selectedTemplate.id)}
                className="block h-[119px] w-[84px] shrink-0 rounded-xs border border-border bg-white shadow-sm"
              />
            )}
            <div className="min-w-0 text-xs">
              <p className="m-0 text-sm font-medium text-text">{selectedTemplate.name}</p>
              <p className="mt-1 mb-0 text-text-secondary">
                <span className="font-medium text-text">Best for</span> {selectedTemplate.bestFor}
              </p>
              <p className="rf-folio mt-2 mb-0">
                {selectedTemplate.typicalLength} ·{' '}
                <span className="capitalize">{selectedTemplate.density}</span>
              </p>
            </div>
          </div>
        </fieldset>
      ) : null}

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
