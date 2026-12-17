import { useEffect, useRef } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import type { FieldErrors, Resolver } from 'react-hook-form';
import {
  createId,
  MAX_FULL_NAME_LENGTH,
  MAX_LOCATION_LENGTH,
  MAX_PHONE_LENGTH,
} from '../../modules/core';
import type { Contact } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import {
  contactToFormValues,
  getSafePreviewHref,
  validateAndNormalizeContactForm,
  type ContactFormValues,
} from './contactFormModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { firstErrorMessage, useUnsavedInput, hasTypedChanges } from './unsavedInput';

const MAX_CONTACT_LINKS = 20;

const contactFormResolver: Resolver<ContactFormValues> = async (values) => {
  const result = validateAndNormalizeContactForm(values);
  if (result.ok) {
    return { values, errors: {} };
  }

  const errors: FieldErrors<ContactFormValues> = {};
  if (result.fieldErrors.fullName) {
    errors.fullName = { type: 'validate', message: result.fieldErrors.fullName };
  }
  if (result.fieldErrors.email) {
    errors.email = { type: 'validate', message: result.fieldErrors.email };
  }
  if (result.fieldErrors.phone) {
    errors.phone = { type: 'validate', message: result.fieldErrors.phone };
  }
  if (result.fieldErrors.location) {
    errors.location = { type: 'validate', message: result.fieldErrors.location };
  }
  if (result.fieldErrors.links) {
    const linksErrors: Array<{
      label?: { type: string; message: string };
      url?: { type: string; message: string };
    }> = [];
    for (const [indexKey, rowError] of Object.entries(result.fieldErrors.links)) {
      const idx = Number(indexKey);
      linksErrors[idx] = {
        ...(rowError.label ? { label: { type: 'validate', message: rowError.label } } : {}),
        ...(rowError.url ? { url: { type: 'validate', message: rowError.url } } : {}),
      };
    }
    errors.links = linksErrors;
  }

  return { values: {}, errors };
};

export interface ContactFormProps {
  initialContact: Contact;
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveContact: (contact: Contact) => void | Promise<void>;
  onDraftChange?: (contact: Contact) => void;
  onClearStatus?: () => void;
  onInvalidDraft?: () => void;
}

export function ContactForm({
  initialContact,
  saving,
  statusMessage,
  errorMessage,
  onSaveContact,
  onDraftChange,
  onClearStatus,
  onInvalidDraft,
}: ContactFormProps) {
  const {
    control,
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isDirty },
  } = useForm<ContactFormValues>({
    defaultValues: contactToFormValues(initialContact),
    resolver: contactFormResolver,
    mode: 'onBlur',
  });

  const lastSyncedContactRef = useRef<string>(JSON.stringify(contactToFormValues(initialContact)));

  useEffect(() => {
    const nextValues = contactToFormValues(initialContact);
    const serialized = JSON.stringify(nextValues);
    if (serialized === lastSyncedContactRef.current) {
      return;
    }
    if (!isDirty) {
      lastSyncedContactRef.current = serialized;
      reset(nextValues);
    }
  }, [initialContact, isDirty, reset]);

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'links',
    keyName: 'fieldKey',
  });

  const removal = useRemovalUndo<ContactFormValues['links']>(replace);
  const watchedValues = useWatch({ control });
  const watchedLinks = watchedValues.links ?? [];
  const fullNameLength = (watchedValues.fullName ?? '').length;
  const phoneLength = (watchedValues.phone ?? '').length;
  const locationLength = (watchedValues.location ?? '').length;
  const lastDraftRef = useRef<string>(JSON.stringify(initialContact));

  const typed =
    isDirty &&
    hasTypedChanges({ ...getValues(), ...watchedValues }, contactToFormValues(initialContact));
  const liveResult = typed
    ? validateAndNormalizeContactForm({ ...getValues(), ...watchedValues } as ContactFormValues)
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? firstErrorMessage(liveResult.fieldErrors) : null);

  useEffect(() => {
    if (!onDraftChange || !isDirty) {
      return;
    }
    const candidate: ContactFormValues = {
      fullName: watchedValues.fullName ?? '',
      email: watchedValues.email ?? '',
      phone: watchedValues.phone ?? '',
      location: watchedValues.location ?? '',
      links: (watchedValues.links ?? []).map((item) => ({
        id: item?.id ?? '',
        label: item?.label ?? '',
        url: item?.url ?? '',
      })),
    };
    const result = validateAndNormalizeContactForm(candidate);
    if (!result.ok) {
      onInvalidDraft?.();
      return;
    }
    const serialized = JSON.stringify(result.contact);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(result.contact);
  }, [isDirty, onDraftChange, onInvalidDraft, watchedValues]);

  useEffect(() => {
    if (isDirty) {
      onClearStatus?.();
    }
  }, [isDirty, onClearStatus]);

  const submitHandler = handleSubmit(
    async (values) => {
      const result = validateAndNormalizeContactForm(values);
      if (result.ok) {
        await onSaveContact(result.contact);
        reset(contactToFormValues(result.contact));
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
      aria-labelledby="contact-form-heading"
      className="rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h2 id="contact-form-heading" className="mt-0 mb-1 text-base font-medium text-text">
        Contact information
      </h2>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Fields are checked when you save. Links only become clickable when they are safe web (https
        or http) or email (mailto) addresses.
      </p>

      <form
        noValidate
        onSubmit={(event) => void submitHandler(event)}
        className="flex flex-col gap-4"
      >
        <UndoRemovalNotice
          notice={removal.notice}
          onUndo={removal.undo}
          onDismiss={removal.dismiss}
          disabled={saving}
        />
        <Field
          label="Full name"
          hint={
            fullNameLength >= Math.floor(MAX_FULL_NAME_LENGTH * 0.8)
              ? `Displayed in your resume header. ${fullNameLength.toLocaleString('en-US')} / ${MAX_FULL_NAME_LENGTH} characters.`
              : 'Displayed in your resume header.'
          }
          {...(errors.fullName?.message ? { error: errors.fullName.message } : {})}
        >
          {(controlProps) => (
            <Input
              placeholder="e.g. Jordan Taylor"
              disabled={saving}
              {...controlProps}
              {...register('fullName')}
            />
          )}
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Email"
            hint="Use a standard address, for example jordan@example.com."
            {...(errors.email?.message ? { error: errors.email.message } : {})}
          >
            {(controlProps) => (
              <Input
                type="email"
                placeholder="jordan@example.invalid"
                disabled={saving}
                {...controlProps}
                {...register('email')}
              />
            )}
          </Field>

          <Field
            label="Phone"
            hint={
              phoneLength >= Math.floor(MAX_PHONE_LENGTH * 0.8)
                ? `Digits, spaces, and + - ( ) are accepted. ${phoneLength.toLocaleString('en-US')} / ${MAX_PHONE_LENGTH} characters.`
                : 'Digits, spaces, and + - ( ) are accepted, for example +1 555-0100.'
            }
            {...(errors.phone?.message ? { error: errors.phone.message } : {})}
          >
            {(controlProps) => (
              <Input
                type="tel"
                placeholder="+1 555-0100"
                disabled={saving}
                {...controlProps}
                {...register('phone')}
              />
            )}
          </Field>
        </div>

        <Field
          label="Location"
          {...(locationLength >= Math.floor(MAX_LOCATION_LENGTH * 0.8)
            ? {
                hint: `${locationLength.toLocaleString('en-US')} / ${MAX_LOCATION_LENGTH} characters.`,
              }
            : {})}
          {...(errors.location?.message ? { error: errors.location.message } : {})}
        >
          {(controlProps) => (
            <Input
              placeholder="Seattle, WA"
              disabled={saving}
              {...controlProps}
              {...register('location')}
            />
          )}
        </Field>

        <fieldset className="m-0 rounded-sm border border-border p-4">
          <legend className="px-1 text-sm font-medium text-text">Links</legend>
          <p className="mt-0 mb-3 text-xs text-text-muted">
            Add portfolio, GitHub, LinkedIn, or mailto links. Invalid or unsafe protocols are never
            activated.
          </p>

          {fields.length === 0 ? (
            <p className="mt-0 mb-3 text-xs text-text-muted">No contact links added yet.</p>
          ) : (
            <div className="mb-3 flex flex-col gap-3">
              {fields.map((field, index) => {
                const rawUrl = watchedLinks[index]?.url ?? field.url ?? '';
                const safeHref = getSafePreviewHref(rawUrl);
                const labelError = errors.links?.[index]?.label?.message;
                const urlError = errors.links?.[index]?.url?.message;

                return (
                  <div
                    key={field.fieldKey}
                    data-slot="contact-link-row"
                    className="rounded-sm border border-border bg-surface-muted p-3"
                  >
                    <input type="hidden" {...register(`links.${index}.id`)} />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field
                        label={`Link ${index + 1} label`}
                        {...(labelError ? { error: labelError } : {})}
                      >
                        {(controlProps) => (
                          <Input
                            placeholder="GitHub"
                            disabled={saving}
                            {...controlProps}
                            {...register(`links.${index}.label`)}
                          />
                        )}
                      </Field>

                      <Field
                        label={`Link ${index + 1} URL`}
                        {...(urlError ? { error: urlError } : {})}
                      >
                        {(controlProps) => (
                          <Input
                            type="url"
                            placeholder="https://example.invalid/profile"
                            disabled={saving}
                            {...controlProps}
                            {...register(`links.${index}.url`)}
                          />
                        )}
                      </Field>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      {safeHref ? (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-link-state="active"
                          className="font-medium text-accent underline"
                        >
                          Preview link ({safeHref})
                        </a>
                      ) : (
                        <span data-link-state="inactive" className="text-text-muted">
                          {rawUrl.trim().length > 0
                            ? 'Link inactive: enter a valid https://, http://, or mailto: URL'
                            : 'Link inactive until a valid URL is entered'}
                        </span>
                      )}

                      <Button
                        type="button"
                        variant="secondary"
                        disabled={saving}
                        onClick={() =>
                          removal.remove(
                            `link ${index + 1}`,
                            getValues('links').map((link) => ({ ...link })),
                            () => remove(index),
                          )
                        }
                      >
                        Remove link
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Button
            type="button"
            variant="secondary"
            disabled={saving || fields.length >= MAX_CONTACT_LINKS}
            onClick={() => append({ id: createId(), label: '', url: '' })}
          >
            Add link
          </Button>
        </fieldset>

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

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save contact'}
          </Button>
        </div>
      </form>
    </section>
  );
}
