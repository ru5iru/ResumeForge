import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  ACCENT_COLOR_IDS,
  APPROVED_FONT_IDS,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_MM,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_MM,
  PAGE_SIZES,
  SPACING_MODES,
} from '../../modules/core';
import type { LayoutSettings } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import {
  ACCENT_LABELS,
  FONT_LABELS,
  layoutSettingsToFormValues,
  restoreDefaultFormattingSettings,
  validateFormattingSettings,
  type FormattingSettingsFieldErrors,
  type FormattingSettingsFormValues,
} from './formattingSettingsModel';
import { useUnsavedInput } from './unsavedInput';

export interface FormattingSettingsFormProps {
  layout: LayoutSettings;
  saving: boolean;
  onSaveLayout: (nextLayout: LayoutSettings) => void | Promise<void>;
}

const SELECT_CLASSES =
  'rf-interactive h-9 w-full rounded-sm border border-border-strong bg-surface px-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50';

export function FormattingSettingsForm({
  layout,
  saving,
  onSaveLayout,
}: FormattingSettingsFormProps) {
  const [draftValues, setDraftValues] = useState<FormattingSettingsFormValues | null>(null);
  const [errors, setErrors] = useState<FormattingSettingsFieldErrors>({});

  const values = draftValues ?? layoutSettingsToFormValues(layout);

  const pending =
    draftValues !== null &&
    JSON.stringify(draftValues) !== JSON.stringify(layoutSettingsToFormValues(layout));
  useUnsavedInput(
    pending ? 'Formatting changes are not applied yet. Use "Save formatting".' : null,
    'page',
  );

  function updateField<K extends keyof FormattingSettingsFormValues>(
    field: K,
    value: FormattingSettingsFormValues[K],
  ) {
    setDraftValues({ ...values, [field]: value });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateFormattingSettings(layout, values);
    if (!validation.ok) {
      setErrors(validation.fieldErrors);
      return;
    }
    setErrors({});
    setDraftValues(null);
    void onSaveLayout(validation.layout);
  }

  function handleRestoreDefaults() {
    const defaults = restoreDefaultFormattingSettings(layout);
    setDraftValues(null);
    setErrors({});
    void onSaveLayout(defaults);
  }

  return (
    <section
      aria-labelledby="formatting-settings-heading"
      data-slot="formatting-settings-form"
      className="rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="formatting-settings-heading" className="m-0 text-sm font-medium text-text">
            Formatting settings
          </h2>
          <p className="mt-1 mb-0 text-xs text-text-muted tabular-nums">
            Bounded page size, approved fonts, font size ({MIN_FONT_SIZE_PT}–{MAX_FONT_SIZE_PT} pt),
            margins ({MIN_MARGIN_MM}–{MAX_MARGIN_MM} mm), and spacing.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={saving}
          onClick={handleRestoreDefaults}
        >
          Restore defaults
        </Button>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Approved font" {...(errors.fontId ? { error: errors.fontId } : {})}>
            {(controlProps) => (
              <select
                value={values.fontId}
                disabled={saving}
                onChange={(event) => updateField('fontId', event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {APPROVED_FONT_IDS.map((fontId) => (
                  <option key={fontId} value={fontId}>
                    {FONT_LABELS[fontId]}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field
            label="Accent colour"
            hint="Applied only to your name and heading rules (7:1+ contrast)"
            {...(errors.accent ? { error: errors.accent } : {})}
          >
            {(controlProps) => (
              <select
                value={values.accent}
                disabled={saving}
                onChange={(event) => updateField('accent', event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {ACCENT_COLOR_IDS.map((accentId) => (
                  <option key={accentId} value={accentId}>
                    {ACCENT_LABELS[accentId]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Page size" {...(errors.pageSize ? { error: errors.pageSize } : {})}>
            {(controlProps) => (
              <select
                value={values.pageSize}
                disabled={saving}
                onChange={(event) => updateField('pageSize', event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field label="Spacing" {...(errors.spacing ? { error: errors.spacing } : {})}>
            {(controlProps) => (
              <select
                value={values.spacing}
                disabled={saving}
                onChange={(event) => updateField('spacing', event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {SPACING_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Font size (pt)"
            hint={`${MIN_FONT_SIZE_PT} to ${MAX_FONT_SIZE_PT} pt in 0.5 pt steps`}
            {...(errors.fontSizePt ? { error: errors.fontSizePt } : {})}
          >
            {(controlProps) => (
              <Input
                type="number"
                step="0.5"
                min={MIN_FONT_SIZE_PT}
                max={MAX_FONT_SIZE_PT}
                value={values.fontSizePt}
                disabled={saving}
                className="tabular-nums"
                onChange={(event) => updateField('fontSizePt', event.target.value)}
                {...controlProps}
              />
            )}
          </Field>

          <Field
            label="Margins (mm)"
            hint={`${MIN_MARGIN_MM} to ${MAX_MARGIN_MM} mm`}
            {...(errors.marginMm ? { error: errors.marginMm } : {})}
          >
            {(controlProps) => (
              <Input
                type="number"
                step="1"
                min={MIN_MARGIN_MM}
                max={MAX_MARGIN_MM}
                value={values.marginMm}
                disabled={saving}
                className="tabular-nums"
                onChange={(event) => updateField('marginMm', event.target.value)}
                {...controlProps}
              />
            )}
          </Field>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? 'Saving…' : 'Save formatting'}
          </Button>
        </div>
      </form>
    </section>
  );
}
