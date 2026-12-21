import { SPACING_OVERRIDE_KEYS } from '../../modules/core';
import type { SpacingMode, SpacingOverrideKey } from '../../modules/core';
import type { TemplateOptionsManifest } from '../../modules/templates';
import { Button, Field, Input } from '../ui';
import {
  countSpacingOverrides,
  getSpacingOverrideRange,
  SPACING_OVERRIDE_LABELS,
  SPACING_PRESET_DISPLAY,
  type SpacingOverrideErrors,
  type SpacingOverrideValues,
} from './formattingSettingsModel';

export interface SpacingCustomizerProps {
  manifest: TemplateOptionsManifest;
  preset: SpacingMode;
  values: SpacingOverrideValues;
  errors: SpacingOverrideErrors;
  disabled: boolean;
  onChange: (key: SpacingOverrideKey, value: string) => void;
  onResetAll: () => void;
}

function formatNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

/**
 * "Customize spacing" disclosure (ADR-0009). Each control is a number input (the keyboard and
 * screen-reader path) paired with a decorative slider; a blank input means "use the preset".
 */
export function SpacingCustomizer({
  manifest,
  preset,
  values,
  errors,
  disabled,
  onChange,
  onResetAll,
}: SpacingCustomizerProps) {
  const customCount = countSpacingOverrides(values);
  const presetValues = SPACING_PRESET_DISPLAY[preset];

  return (
    <details
      data-slot="spacing-customizer"
      className="rounded-sm border border-border bg-surface-muted/40 p-3 sm:col-span-2"
      {...(customCount > 0 || Object.keys(errors).length > 0 ? { open: true } : {})}
    >
      <summary className="cursor-pointer text-sm font-medium text-text">
        Customize spacing
        <span data-slot="spacing-custom-count" className="rf-folio ml-2">
          {customCount > 0 ? `${customCount} custom` : `preset: ${preset}`}
        </span>
      </summary>

      <div className="mt-3 flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SPACING_OVERRIDE_KEYS.map((key) => {
            const range = getSpacingOverrideRange(manifest, key);
            const raw = values[key] ?? '';
            const parsed = raw.trim().length > 0 ? Number(raw) : Number.NaN;
            const presetValue = presetValues[key];
            const sliderValue = Number.isNaN(parsed)
              ? (presetValue ?? range.min)
              : Math.min(range.max, Math.max(range.min, parsed));
            const label = SPACING_OVERRIDE_LABELS[key];
            const placeholder = presetValue === null ? 'default' : formatNumber(presetValue);
            const error = errors[key];

            return (
              <div key={key} data-slot={`spacing-control-${key}`} className="flex flex-col gap-1">
                <Field
                  label={label}
                  hint={`${formatNumber(range.min)} to ${formatNumber(range.max)}, step ${formatNumber(range.step)}`}
                  {...(error ? { error } : {})}
                >
                  {(controlProps) => (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="range"
                        aria-hidden="true"
                        tabIndex={-1}
                        min={range.min}
                        max={range.max}
                        step={range.step}
                        value={sliderValue}
                        disabled={disabled}
                        onChange={(event) => onChange(key, event.target.value)}
                        className="min-w-[6rem] flex-1 accent-accent"
                      />
                      <Input
                        type="number"
                        inputMode="decimal"
                        step={range.step}
                        min={range.min}
                        max={range.max}
                        value={raw}
                        placeholder={placeholder}
                        disabled={disabled}
                        className="w-24 shrink-0 tabular-nums"
                        onChange={(event) => onChange(key, event.target.value)}
                        {...controlProps}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={disabled || raw.trim().length === 0}
                        aria-label={`Reset ${label} to preset`}
                        onClick={() => onChange(key, '')}
                      >
                        Reset
                      </Button>
                    </div>
                  )}
                </Field>
              </div>
            );
          })}
        </div>

        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || customCount === 0}
            onClick={onResetAll}
          >
            Reset all spacing to preset
          </Button>
        </div>
      </div>
    </details>
  );
}
