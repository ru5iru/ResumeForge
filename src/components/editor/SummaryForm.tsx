import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { Resolver } from 'react-hook-form';
import { Button, Field, Textarea } from '../ui';
import {
  MAX_SUMMARY_LENGTH,
  validateSummaryForm,
  type SummaryFormValues,
} from './summaryFormModel';
import { useUnsavedInput } from './unsavedInput';

const summaryFormResolver: Resolver<SummaryFormValues> = async (values) => {
  const result = validateSummaryForm(values);
  if (result.ok) {
    return { values, errors: {} };
  }
  return {
    values: {},
    errors: {
      summary: {
        type: 'validate',
        message: result.error,
      },
    },
  };
};

export interface SummaryFormProps {
  initialSummary?: string | undefined;
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveSummary: (summary: string | undefined) => void | Promise<void>;
  onDraftChange?: (summary: string | undefined) => void;
  onClearStatus?: () => void;
  onInvalidDraft?: () => void;
}

export function SummaryForm({
  initialSummary,
  saving,
  statusMessage,
  errorMessage,
  onSaveSummary,
  onDraftChange,
  onClearStatus,
  onInvalidDraft,
}: SummaryFormProps) {
  const {
    control,
    register,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<SummaryFormValues>({
    defaultValues: { summary: initialSummary ?? '' },
    resolver: summaryFormResolver,
    mode: 'onBlur',
  });

  const lastSyncedSummaryRef = useRef<string>(initialSummary ?? '');

  useEffect(() => {
    const nextSummary = initialSummary ?? '';
    if (nextSummary === lastSyncedSummaryRef.current) {
      return;
    }
    if (!isDirty) {
      lastSyncedSummaryRef.current = nextSummary;
      reset({ summary: nextSummary });
    }
  }, [initialSummary, isDirty, reset]);

  const watchedSummary = useWatch({ control, name: 'summary' }) ?? '';
  const normalizedLength = watchedSummary.replace(/\r\n?/g, '\n').length;
  const isBlank = watchedSummary.trim().length === 0;
  const lastDraftRef = useRef<string | undefined>(initialSummary);

  const liveResult = isDirty ? validateSummaryForm({ summary: watchedSummary }) : null;
  useUnsavedInput(liveResult && !liveResult.ok ? liveResult.error : null);

  useEffect(() => {
    if (!onDraftChange || !isDirty) {
      return;
    }
    const result = validateSummaryForm({ summary: watchedSummary });
    if (!result.ok) {
      onInvalidDraft?.();
      return;
    }
    if (result.summary === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = result.summary;
    onDraftChange(result.summary);
  }, [isDirty, onDraftChange, onInvalidDraft, watchedSummary]);

  useEffect(() => {
    if (isDirty) {
      onClearStatus?.();
    }
  }, [isDirty, onClearStatus]);

  const submitHandler = handleSubmit(
    async (values) => {
      const result = validateSummaryForm(values);
      if (result.ok) {
        await onSaveSummary(result.summary);
        reset({ summary: result.summary ?? '' });
      } else {
        onClearStatus?.();
        onInvalidDraft?.();
      }
    },
    () => {
      onClearStatus?.();
      onInvalidDraft?.();
    },
  );

  const hasFieldErrors = Object.keys(errors).length > 0;
  const visibleStatusMessage = !isDirty && !hasFieldErrors && !errorMessage ? statusMessage : null;

  return (
    <section
      aria-labelledby="summary-form-heading"
      className="rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h2 id="summary-form-heading" className="mt-0 mb-1 text-base font-medium text-text">
        Professional summary
      </h2>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Write a concise multiline summary. Line breaks are preserved as entered; leaving the summary
        blank excludes this section from the saved resume.
      </p>

      <form
        noValidate
        onSubmit={(event) => void submitHandler(event)}
        className="flex flex-col gap-4"
      >
        <Field
          label="Summary"
          hint={
            isBlank
              ? 'Blank summary will be excluded from the saved document.'
              : `${normalizedLength} / ${MAX_SUMMARY_LENGTH} characters`
          }
          {...(errors.summary?.message ? { error: errors.summary.message } : {})}
        >
          {(controlProps) => (
            <Textarea
              rows={6}
              defaultValue={initialSummary ?? ''}
              placeholder="Principal software engineer specializing in local-first web applications..."
              disabled={saving}
              {...controlProps}
              {...register('summary')}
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

        {visibleStatusMessage ? (
          <p role="status" className="m-0 text-xs font-medium text-success">
            {visibleStatusMessage}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={saving || isBlank}
            onClick={() => setValue('summary', '', { shouldDirty: true, shouldValidate: true })}
          >
            Clear summary
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save summary'}
          </Button>
        </div>
      </form>
    </section>
  );
}
