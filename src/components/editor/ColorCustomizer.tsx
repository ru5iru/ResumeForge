import { COLOR_KEYS } from '../../modules/core';
import type { ColorKey } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import {
  COLOR_LABELS,
  COLOR_SWATCHES,
  countColors,
  describeColorContrast,
  isDarkBackground,
  normalizeHexInput,
  type ColorErrors,
  type ColorValues,
} from './formattingSettingsModel';

export interface ColorCustomizerProps {
  values: ColorValues;
  errors: ColorErrors;
  disabled: boolean;
  onChange: (key: ColorKey, value: string) => void;
  onClearAll: () => void;
}

const PLACEHOLDERS: Readonly<Record<ColorKey, string>> = {
  background: '#FFFFFF',
  text: '#000000',
  heading: 'same as text',
};

/**
 * "Page colours" disclosure (ADR-0010). Curated swatches plus a typed hex per field; the hex input is
 * the keyboard and screen-reader path. Saving is blocked when contrast is below WCAG AA (4.5:1).
 */
export function ColorCustomizer({
  values,
  errors,
  disabled,
  onChange,
  onClearAll,
}: ColorCustomizerProps) {
  const count = countColors(values);
  const readouts = describeColorContrast(values);
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <details
      data-slot="color-customizer"
      className="rounded-sm border border-border bg-surface-muted/40 p-3 sm:col-span-2"
      {...(count > 0 || hasErrors ? { open: true } : {})}
    >
      <summary className="cursor-pointer text-sm font-medium text-text">
        Page colours
        <span data-slot="color-custom-count" className="rf-folio ml-2">
          {count > 0 ? `${count} custom` : 'default: black on white'}
        </span>
      </summary>

      <div className="mt-3 flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {COLOR_KEYS.map((key) => {
            const label = COLOR_LABELS[key];
            const raw = values[key] ?? '';
            const normalized = normalizeHexInput(raw);
            const error = errors[key];
            return (
              <div key={key} data-slot={`color-control-${key}`} className="flex flex-col gap-2">
                <Field
                  label={label}
                  hint="Six-digit hex, such as #1A2B3C"
                  {...(error ? { error } : {})}
                >
                  {(controlProps) => (
                    <Input
                      type="text"
                      inputMode="text"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={7}
                      value={raw}
                      placeholder={PLACEHOLDERS[key]}
                      disabled={disabled}
                      className="font-mono uppercase"
                      onChange={(event) => onChange(key, event.target.value)}
                      {...controlProps}
                    />
                  )}
                </Field>
                <div
                  role="group"
                  aria-label={`${label} swatches`}
                  className="flex flex-wrap gap-1.5"
                >
                  {COLOR_SWATCHES[key].map((swatch) => {
                    const selected = normalized === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        data-swatch=""
                        disabled={disabled}
                        aria-pressed={selected}
                        title={`${swatch.name} ${swatch.hex}`}
                        aria-label={`${swatch.name} ${swatch.hex} for ${key}`}
                        onClick={() => onChange(key, swatch.hex)}
                        style={{ backgroundColor: swatch.hex }}
                        className={`rf-interactive h-7 w-7 rounded-full border border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                          selected ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
                        }`}
                      />
                    );
                  })}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled || raw.trim().length === 0}
                    aria-label={`Use default for ${key}`}
                    onClick={() => onChange(key, '')}
                  >
                    Default
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {readouts.length > 0 ? (
          <ul
            data-slot="color-contrast"
            className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs tabular-nums"
          >
            {readouts.map((readout) => (
              <li
                key={readout.key}
                data-tone={readout.ok ? 'good' : 'bad'}
                className={readout.ok ? 'text-success' : 'text-danger'}
              >
                {readout.key === 'text' ? 'Text' : 'Heading'} contrast{' '}
                {(Math.floor(readout.ratio * 10) / 10).toFixed(1)}:1
                {readout.ok ? ' (passes AA)' : ` (needs ${readout.required}:1)`}
              </li>
            ))}
          </ul>
        ) : null}

        {isDarkBackground(values) ? (
          <p data-slot="color-print-note" className="m-0 text-xs text-text-secondary">
            Dark backgrounds use a lot of ink when printed and some applicant systems may not read
            them well. Light backgrounds are safer for submissions.
          </p>
        ) : null}

        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || count === 0}
            onClick={onClearAll}
          >
            Clear colours
          </Button>
        </div>
      </div>
    </details>
  );
}
