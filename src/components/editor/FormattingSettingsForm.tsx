import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  DATE_STYLES,
  DOCUMENT_LANGUAGES,
  type LayoutSettings,
  type ColorKey,
  type SectionSpacingKey,
  type SpacingMode,
  type SpacingOverrideKey,
} from '../../modules/core';
import { getTemplateOptionsManifest } from '../templates/templateGalleryModel';
import { Button, Field, Input } from '../ui';
import {
  ACCENT_LABELS,
  DATE_STYLE_LABELS,
  FONT_LABELS,
  LANGUAGE_LABELS,
  layoutSettingsToFormValues,
  restoreDefaultFormattingSettings,
  validateFormattingSettings,
  withOptionalLayoutKeysCleared,
  type FormattingSettingsFieldErrors,
  countSpacingOverrides,
  describePageFit,
  type PageFitInfo,
  type FormattingSettingsFormValues,
  type SpacingSectionOption,
} from './formattingSettingsModel';
import { ColorCustomizer } from './ColorCustomizer';
import { SectionSpacingCustomizer } from './SectionSpacingCustomizer';
import { SpacingCustomizer } from './SpacingCustomizer';
import { useUnsavedInput } from './unsavedInput';

export interface FormattingSettingsFormProps {
  layout: LayoutSettings;
  saving: boolean;
  onSaveLayout: (nextLayout: LayoutSettings) => void | Promise<void>;
  /** Page count of the last compile for this resume; `null` when it has not been compiled. */
  pageFit?: PageFitInfo | null;
  /** Sections offered under "Spacing by section" (ADR-0012); none hides the control. */
  sections?: readonly SpacingSectionOption[];
}

const SELECT_CLASSES =
  'rf-interactive h-9 w-full rounded-sm border border-border-strong bg-surface px-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50';

export function FormattingSettingsForm({
  pageFit,
  sections = [],
  layout,
  saving,
  onSaveLayout,
}: FormattingSettingsFormProps) {
  const pageFitMessage = describePageFit(pageFit);
  const [draftValues, setDraftValues] = useState<FormattingSettingsFormValues | null>(null);
  const [errors, setErrors] = useState<FormattingSettingsFieldErrors>({});
  const [presetNotice, setPresetNotice] = useState<string | null>(null);

  const values = draftValues ?? layoutSettingsToFormValues(layout);
  const manifest = getTemplateOptionsManifest(layout.templateId);

  const fontOptions = manifest.fontIds.includes(layout.fontId)
    ? manifest.fontIds
    : [layout.fontId, ...manifest.fontIds];
  const pageSizeOptions = manifest.pageSizes.includes(layout.pageSize)
    ? manifest.pageSizes
    : [layout.pageSize, ...manifest.pageSizes];
  const spacingOptions = manifest.spacings.includes(layout.spacing)
    ? manifest.spacings
    : [layout.spacing, ...manifest.spacings];
  const accentOptions = manifest.accents.includes(layout.accent)
    ? manifest.accents
    : [layout.accent, ...manifest.accents];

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

  function handleSpacingPresetChange(next: string) {
    // A preset is a starting point: choosing one drops the custom values from this draft. Nothing is
    // saved until "Save formatting", so leaving the form keeps the stored values (ADR-0009).
    const hadCustom = countSpacingOverrides(values.spacingOverrides) > 0;
    setDraftValues({ ...values, spacing: next, spacingOverrides: {} });
    setPresetNotice(
      hadCustom ? 'Custom spacing cleared for this draft. Save formatting to apply.' : null,
    );
  }

  function handleOverrideChange(key: SpacingOverrideKey, value: string) {
    setPresetNotice(null);
    setDraftValues({ ...values, spacingOverrides: { ...values.spacingOverrides, [key]: value } });
  }

  function handleSectionSpacingChange(section: string, key: SectionSpacingKey, value: string) {
    setPresetNotice(null);
    setDraftValues({
      ...values,
      sectionSpacing: {
        ...values.sectionSpacing,
        [section]: { ...values.sectionSpacing?.[section], [key]: value },
      },
    });
  }

  function handleColorChange(key: ColorKey, value: string) {
    setDraftValues({ ...values, colors: { ...values.colors, [key]: value } });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateFormattingSettings(layout, values);
    if (!validation.ok) {
      setErrors(validation.fieldErrors);
      return;
    }
    setErrors({});
    setPresetNotice(null);
    setDraftValues(null);
    void onSaveLayout(withOptionalLayoutKeysCleared(layout, validation.layout));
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
            Supported by this template: font size {manifest.fontSizePt.min}–
            {manifest.fontSizePt.max} pt, margins {manifest.marginMm.min}–{manifest.marginMm.max}{' '}
            mm, spacing {manifest.spacings.join(' / ')}.
          </p>
          {manifest.note ? (
            <p data-slot="template-options-note" className="mt-1 mb-0 text-xs text-text-secondary">
              {manifest.note}
            </p>
          ) : null}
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

      <p
        role="status"
        data-slot="page-fit"
        data-tone={pageFitMessage.tone}
        className={`mt-0 mb-4 rounded-sm border px-3 py-2 text-xs tabular-nums ${
          pageFitMessage.tone === 'good'
            ? 'border-success bg-surface-muted text-success'
            : pageFitMessage.tone === 'warn'
              ? 'border-warning bg-surface-muted text-text'
              : 'border-border bg-surface-muted/60 text-text-secondary'
        }`}
      >
        {pageFitMessage.text}
      </p>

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
                {fontOptions.map((fontId) => (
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
                {accentOptions.map((accentId) => (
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
                {pageSizeOptions.map((size) => (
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
                onChange={(event) => handleSpacingPresetChange(event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {spacingOptions.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <SpacingCustomizer
            manifest={manifest}
            preset={values.spacing as SpacingMode}
            values={values.spacingOverrides ?? {}}
            errors={errors.spacingOverrides ?? {}}
            disabled={saving}
            onChange={handleOverrideChange}
            onResetAll={() => {
              // Resets the document-wide values (ADR-0009); per-section values have their own reset.
              handleSpacingPresetChange(values.spacing);
            }}
          />
          {sections.length > 0 ? (
            <SectionSpacingCustomizer
              manifest={manifest}
              sections={sections}
              values={values.sectionSpacing ?? {}}
              errors={errors.sectionSpacing ?? {}}
              disabled={saving}
              onChange={handleSectionSpacingChange}
              onResetAll={() => setDraftValues({ ...values, sectionSpacing: {} })}
            />
          ) : null}
          {presetNotice ? (
            <p
              role="status"
              data-slot="spacing-preset-notice"
              className="m-0 text-xs text-text-secondary sm:col-span-2"
            >
              {presetNotice}
            </p>
          ) : null}

          <ColorCustomizer
            values={values.colors ?? {}}
            errors={errors.colors ?? {}}
            disabled={saving}
            onChange={handleColorChange}
            onClearAll={() => setDraftValues({ ...values, colors: {} })}
          />

          <Field
            label="Document language"
            hint="Localises PDF section headings, months, Present, Grade, and Technologies"
            {...(errors.language ? { error: errors.language } : {})}
          >
            {(controlProps) => (
              <select
                value={values.language}
                disabled={saving}
                onChange={(event) => updateField('language', event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {DOCUMENT_LANGUAGES.map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field
            label="Date style"
            hint="Year-only dates always stay YYYY"
            {...(errors.dateStyle ? { error: errors.dateStyle } : {})}
          >
            {(controlProps) => (
              <select
                value={values.dateStyle ?? layout.dateStyle}
                disabled={saving}
                onChange={(event) => updateField('dateStyle', event.target.value)}
                className={SELECT_CLASSES}
                {...controlProps}
              >
                {DATE_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {DATE_STYLE_LABELS[style]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Font size (pt)"
            hint={`${manifest.fontSizePt.min} to ${manifest.fontSizePt.max} pt in 0.5 pt steps`}
            {...(errors.fontSizePt ? { error: errors.fontSizePt } : {})}
          >
            {(controlProps) => (
              <Input
                type="number"
                step="0.5"
                min={manifest.fontSizePt.min}
                max={manifest.fontSizePt.max}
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
            hint={`${manifest.marginMm.min} to ${manifest.marginMm.max} mm`}
            {...(errors.marginMm ? { error: errors.marginMm } : {})}
          >
            {(controlProps) => (
              <Input
                type="number"
                step="1"
                min={manifest.marginMm.min}
                max={manifest.marginMm.max}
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
