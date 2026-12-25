import { SECTION_SPACING_KEYS } from '../../modules/core';
import type { SectionSpacingKey } from '../../modules/core';
import type { TemplateOptionsManifest } from '../../modules/templates';
import { Button, Field, Input } from '../ui';
import {
  countSectionSpacing,
  getSectionSpacingRange,
  SECTION_SPACING_LABELS,
  type SectionSpacingErrors,
  type SectionSpacingValues,
  type SpacingSectionOption,
} from './formattingSettingsModel';

export interface SectionSpacingCustomizerProps {
  manifest: TemplateOptionsManifest;
  sections: readonly SpacingSectionOption[];
  values: SectionSpacingValues;
  errors: SectionSpacingErrors;
  disabled: boolean;
  onChange: (section: string, key: SectionSpacingKey, value: string) => void;
  onResetAll: () => void;
}

function formatNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

/**
 * "Spacing by section" disclosure (ADR-0012). Each section has two optional number inputs that
 * replace the document-wide value for that section only; blank means "use the document value".
 */
export function SectionSpacingCustomizer({
  manifest,
  sections,
  values,
  errors,
  disabled,
  onChange,
  onResetAll,
}: SectionSpacingCustomizerProps) {
  const customCount = countSectionSpacing(values);

  return (
    <details
      data-slot="section-spacing-customizer"
      className="rounded-sm border border-border bg-surface-muted/40 p-3 sm:col-span-2"
      {...(customCount > 0 || Object.keys(errors).length > 0 ? { open: true } : {})}
    >
      <summary className="cursor-pointer text-sm font-medium text-text">
        Spacing by section
        <span data-slot="section-spacing-count" className="rf-folio ml-2">
          {customCount > 0 ? `${customCount} custom` : 'same for all'}
        </span>
      </summary>

      <div className="mt-3 flex flex-col gap-4">
        {sections.length === 0 ? (
          <p className="m-0 text-sm text-text-secondary">This resume has no visible sections.</p>
        ) : null}
        {sections.map((section) => (
          <fieldset
            key={section.key}
            data-slot="section-spacing-group"
            data-section={section.key}
            className="m-0 flex flex-col gap-2 border-0 p-0"
          >
            <legend className="mb-1 p-0 text-sm font-medium text-text">{section.label}</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SECTION_SPACING_KEYS.map((key) => {
                const range = getSectionSpacingRange(manifest, key);
                const raw = values[section.key]?.[key] ?? '';
                const label = `${section.label}: ${SECTION_SPACING_LABELS[key]}`;
                const error = errors[section.key]?.[key];
                return (
                  <Field
                    key={key}
                    label={label}
                    hint={`${formatNumber(range.min)} to ${formatNumber(range.max)}, step ${formatNumber(range.step)}`}
                    {...(error ? { error } : {})}
                  >
                    {(controlProps) => (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="number"
                          inputMode="decimal"
                          step={range.step}
                          min={range.min}
                          max={range.max}
                          value={raw}
                          placeholder="document"
                          disabled={disabled}
                          className="w-24 shrink-0 tabular-nums"
                          onChange={(event) => onChange(section.key, key, event.target.value)}
                          {...controlProps}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled || raw.trim().length === 0}
                          aria-label={`Reset ${label} to the document value`}
                          onClick={() => onChange(section.key, key, '')}
                        >
                          Reset
                        </Button>
                      </div>
                    )}
                  </Field>
                );
              })}
            </div>
          </fieldset>
        ))}

        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || customCount === 0}
            onClick={onResetAll}
          >
            Reset all section spacing
          </Button>
        </div>
      </div>
    </details>
  );
}
