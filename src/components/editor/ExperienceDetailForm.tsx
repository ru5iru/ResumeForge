import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { FieldErrors, Resolver } from 'react-hook-form';
import type { ExperienceEntry } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import {
  experienceEntryToDetailValues,
  validateAndNormalizeExperienceDetail,
  type ExperienceDetailFormValues,
} from './experienceDetailModel';
import { firstErrorMessage, useUnsavedInput } from './unsavedInput';

export interface ExperienceDetailFormProps {
  entry: ExperienceEntry;
  saving: boolean;
  onSaveEntry: (entry: ExperienceEntry) => void | Promise<void>;
  onDraftChange?: (entry: ExperienceEntry) => void;
}

export function ExperienceDetailForm({
  entry,
  saving,
  onSaveEntry,
  onDraftChange,
}: ExperienceDetailFormProps) {
  const resolver = useMemo<Resolver<ExperienceDetailFormValues>>(
    () => async (values) => {
      const result = validateAndNormalizeExperienceDetail(entry, values);
      if (result.ok) {
        return { values, errors: {} };
      }

      const errors: FieldErrors<ExperienceDetailFormValues> = {};
      if (result.fieldErrors.company) {
        errors.company = { type: 'validate', message: result.fieldErrors.company };
      }
      if (result.fieldErrors.role) {
        errors.role = { type: 'validate', message: result.fieldErrors.role };
      }
      if (result.fieldErrors.location) {
        errors.location = { type: 'validate', message: result.fieldErrors.location };
      }
      if (result.fieldErrors.start) {
        errors.startYear = { type: 'validate', message: result.fieldErrors.start };
      }
      if (result.fieldErrors.end) {
        errors.endYear = { type: 'validate', message: result.fieldErrors.end };
      }
      return { values: {}, errors };
    },
    [entry],
  );

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ExperienceDetailFormValues>({
    defaultValues: experienceEntryToDetailValues(entry),
    resolver,
    mode: 'onBlur',
  });

  const watched = useWatch({ control });
  const liveValidation = validateAndNormalizeExperienceDetail(entry, {
    company: watched.company ?? entry.company,
    role: watched.role ?? entry.role,
    location: watched.location ?? entry.location ?? '',
    startYear: watched.startYear ?? (entry.start ? String(entry.start.year) : ''),
    startMonth:
      watched.startMonth ?? (entry.start?.month !== undefined ? String(entry.start.month) : ''),
    endYear: watched.endYear ?? (entry.end ? String(entry.end.year) : ''),
    endMonth: watched.endMonth ?? (entry.end?.month !== undefined ? String(entry.end.month) : ''),
    current: watched.current ?? entry.current,
  });

  const liveEndError =
    errors.endYear?.message ?? (!liveValidation.ok ? liveValidation.fieldErrors.end : undefined);
  const liveStartError =
    errors.startYear?.message ??
    (!liveValidation.ok ? liveValidation.fieldErrors.start : undefined);

  useUnsavedInput(
    isDirty && !liveValidation.ok ? firstErrorMessage(liveValidation.fieldErrors) : null,
  );

  const lastDraftRef = useRef<string>(JSON.stringify(entry));

  useEffect(() => {
    if (!onDraftChange || !isDirty || !liveValidation.ok) {
      return;
    }
    const serialized = JSON.stringify(liveValidation.entry);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(liveValidation.entry);
  }, [isDirty, liveValidation, onDraftChange]);

  const submitHandler = handleSubmit((values) => {
    const result = validateAndNormalizeExperienceDetail(entry, values);
    if (result.ok) {
      void onSaveEntry(result.entry);
    }
  });

  return (
    <form
      noValidate
      data-slot="experience-detail-form"
      onSubmit={(event) => void submitHandler(event)}
      className="flex flex-col gap-3 rounded-sm border border-border bg-surface p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label="Employer / Company"
          {...(errors.company?.message ? { error: errors.company.message } : {})}
        >
          {(controlProps) => (
            <Input
              defaultValue={entry.company}
              placeholder="e.g. Northstar Systems"
              disabled={saving}
              {...controlProps}
              {...register('company')}
            />
          )}
        </Field>

        <Field
          label="Role / Title"
          {...(errors.role?.message ? { error: errors.role.message } : {})}
        >
          {(controlProps) => (
            <Input
              defaultValue={entry.role}
              placeholder="e.g. Staff Software Engineer"
              disabled={saving}
              {...controlProps}
              {...register('role')}
            />
          )}
        </Field>
      </div>

      <Field
        label="Location"
        {...(errors.location?.message ? { error: errors.location.message } : {})}
      >
        {(controlProps) => (
          <Input
            defaultValue={entry.location ?? ''}
            placeholder="e.g. Seattle, WA (Remote)"
            disabled={saving}
            {...controlProps}
            {...register('location')}
          />
        )}
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <fieldset className="m-0 rounded-sm border border-border p-3">
          <legend className="px-1 text-xs font-semibold text-text">Start date</legend>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Start year" {...(liveStartError ? { error: liveStartError } : {})}>
              {(controlProps) => (
                <Input
                  defaultValue={entry.start ? String(entry.start.year) : ''}
                  inputMode="numeric"
                  placeholder="2022"
                  disabled={saving}
                  {...controlProps}
                  {...register('startYear')}
                />
              )}
            </Field>
            <Field label="Start month" hint="Optional (1–12)">
              {(controlProps) => (
                <Input
                  defaultValue={entry.start?.month !== undefined ? String(entry.start.month) : ''}
                  inputMode="numeric"
                  placeholder="3"
                  disabled={saving}
                  {...controlProps}
                  {...register('startMonth')}
                />
              )}
            </Field>
          </div>
        </fieldset>

        <fieldset className="m-0 rounded-sm border border-border p-3">
          <legend className="px-1 text-xs font-semibold text-text">End date</legend>
          <div className="mb-2 flex items-center gap-2">
            <input
              id={`exp-current-${entry.id}`}
              type="checkbox"
              defaultChecked={entry.current}
              disabled={saving}
              {...register('current')}
              className="h-4 w-4 accent-accent"
            />
            <label htmlFor={`exp-current-${entry.id}`} className="text-xs font-medium text-text">
              I currently work in this role
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="End year" {...(liveEndError ? { error: liveEndError } : {})}>
              {(controlProps) => (
                <Input
                  defaultValue={entry.end ? String(entry.end.year) : ''}
                  inputMode="numeric"
                  placeholder="2025"
                  disabled={saving}
                  {...controlProps}
                  {...register('endYear')}
                />
              )}
            </Field>
            <Field label="End month" hint="Optional (1–12)">
              {(controlProps) => (
                <Input
                  defaultValue={entry.end?.month !== undefined ? String(entry.end.month) : ''}
                  inputMode="numeric"
                  placeholder="11"
                  disabled={saving}
                  {...controlProps}
                  {...register('endMonth')}
                />
              )}
            </Field>
          </div>
        </fieldset>
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save role details'}
        </Button>
      </div>
    </form>
  );
}
