import { Button, Field, Textarea } from '../ui';
import { countRawLines, MAX_RAW_RESUME_TEXT_LENGTH, validateRawResumeText } from './rawTextInput';

export interface RawResumeInputProps {
  readonly value: string;
  readonly maxLength?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly onChange: (nextValue: string) => void;
  readonly onClear?: (() => void) | undefined;
}

export function RawResumeInput({
  value,
  maxLength = MAX_RAW_RESUME_TEXT_LENGTH,
  disabled = false,
  onChange,
  onClear,
}: RawResumeInputProps) {
  const validation = validateRawResumeText(value, maxLength);
  const lengthError =
    !validation.ok && validation.reason === 'too_long' ? validation.message : undefined;
  const lineCount = countRawLines(value);

  return (
    <div className="flex flex-col gap-3">
      <Field
        id="raw-resume-text"
        label="Paste raw resume text"
        hint="Plain text only. Your original text is retained verbatim locally and is never interpreted as HTML."
        {...(lengthError ? { error: lengthError } : {})}
      >
        {(controlProps) => (
          <Textarea
            value={value}
            disabled={disabled}
            rows={10}
            spellCheck={false}
            placeholder="Paste your existing plain-text resume here…"
            onChange={(event) => onChange(event.target.value)}
            className="font-mono text-xs leading-relaxed"
            {...controlProps}
          />
        )}
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
        <p className="m-0">
          {value.length.toLocaleString('en-US')} / {maxLength.toLocaleString('en-US')} characters ·{' '}
          {lineCount} {lineCount === 1 ? 'line' : 'lines'}
        </p>
        {onClear && value.length > 0 ? (
          <Button variant="ghost" size="sm" disabled={disabled} onClick={onClear}>
            Clear text
          </Button>
        ) : null}
      </div>
    </div>
  );
}
