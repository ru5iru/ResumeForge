import { useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { validateResumeTitle } from '../../modules/core';
import { Button, Dialog, Field, Input } from '../ui';

export interface RenameResumeDialogProps {
  /** The resume being renamed, or null when the dialog is closed. */
  readonly currentTitle: string | null;
  readonly renaming?: boolean | undefined;
  /** Error from saving (for example a conflict), shown inside the dialog. */
  readonly errorMessage?: string | null | undefined;
  readonly onCancel: () => void;
  readonly onConfirm: (title: string) => void;
}

/** Shared by the Dashboard and the editor so both apply the same validation. */
export function RenameResumeDialog({
  currentTitle,
  renaming = false,
  errorMessage = null,
  onCancel,
  onConfirm,
}: RenameResumeDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Dialog
      open={currentTitle !== null}
      onClose={renaming ? () => undefined : onCancel}
      title="Rename resume"
      description="The name appears in your resume list and in exported file names. Your resume content does not change."
      initialFocusRef={inputRef}
    >
      {/* Mounted only while open, so each opening starts from the current title. */}
      {currentTitle !== null ? (
        <RenameForm
          currentTitle={currentTitle}
          renaming={renaming}
          errorMessage={errorMessage}
          inputRef={inputRef}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      ) : null}
    </Dialog>
  );
}

interface RenameFormProps {
  readonly currentTitle: string;
  readonly renaming: boolean;
  readonly errorMessage: string | null;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly onCancel: () => void;
  readonly onConfirm: (title: string) => void;
}

function RenameForm({
  currentTitle,
  renaming,
  errorMessage,
  inputRef,
  onCancel,
  onConfirm,
}: RenameFormProps) {
  const [value, setValue] = useState(currentTitle);
  const [touched, setTouched] = useState(false);

  const validation = validateResumeTitle(value);
  const unchanged = validation.ok && validation.title === currentTitle;
  const fieldError = touched && !validation.ok ? validation.message : undefined;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (renaming) return;
    setTouched(true);
    if (!validation.ok) {
      inputRef.current?.focus();
      return;
    }
    if (unchanged) {
      onCancel();
      return;
    }
    onConfirm(validation.title);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label="Resume name" {...(fieldError ? { error: fieldError } : {})}>
        {(controlProps) => (
          <Input
            {...controlProps}
            ref={inputRef}
            value={value}
            disabled={renaming}
            autoComplete="off"
            onChange={(event) => {
              setValue(event.target.value);
              setTouched(true);
            }}
          />
        )}
      </Field>
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          {errorMessage}
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" disabled={renaming} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={renaming}>
          Save name
        </Button>
      </div>
    </form>
  );
}
