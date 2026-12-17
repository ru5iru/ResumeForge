import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { BulletItem } from '../../modules/core';
import { Button, Field, AutoGrowTextarea } from '../ui';
import {
  addExperienceBullet,
  getKeyboardReorderTargetIndex,
  MAX_EXPERIENCE_BULLETS,
  removeExperienceBulletById,
  reorderExperienceBullets,
  updateExperienceBulletText,
  validateExperienceBullets,
} from './experienceBulletModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { firstErrorMessage, useUnsavedInput, hasTypedChanges } from './unsavedInput';

export interface ExperienceBulletEditorProps {
  entryId: string;
  initialBullets: readonly BulletItem[];
  saving: boolean;
  onSaveBullets: (bullets: BulletItem[]) => void | Promise<void>;
  onDraftChange?: (bullets: BulletItem[]) => void;
}

export function ExperienceBulletEditor({
  entryId,
  initialBullets,
  saving,
  onSaveBullets,
  onDraftChange,
}: ExperienceBulletEditorProps) {
  const [bullets, setBullets] = useState<BulletItem[]>(() => [...initialBullets]);
  const [rowErrors, setRowErrors] = useState<Readonly<Record<number, string>>>({});
  const removal = useRemovalUndo<BulletItem[]>(setBullets);
  const inputRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  const [initialSnapshot] = useState(() => bullets);
  const liveResult = hasTypedChanges(bullets, initialSnapshot)
    ? validateExperienceBullets(bullets)
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? firstErrorMessage(liveResult) : null);

  const mountedRef = useRef(false);
  const lastDraftRef = useRef<string>(JSON.stringify(initialBullets));

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!onDraftChange) {
      return;
    }
    const validation = validateExperienceBullets(bullets);
    if (!validation.ok) {
      return;
    }
    const serialized = JSON.stringify(validation.bullets);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(validation.bullets);
  }, [bullets, onDraftChange]);

  function handleMove(fromIndex: number, toIndex: number, focusMovedInput = false) {
    if (toIndex < 0 || toIndex >= bullets.length || fromIndex === toIndex) {
      return;
    }
    setBullets((prev) => reorderExperienceBullets(prev, fromIndex, toIndex));
    setRowErrors({});
    if (focusMovedInput) {
      queueMicrotask(() => {
        inputRefs.current[toIndex]?.focus();
      });
    }
  }

  function handleInputKeyDown(index: number, event: KeyboardEvent<HTMLTextAreaElement>) {
    const target = getKeyboardReorderTargetIndex(index, event.key, event.altKey, bullets.length);
    if (target === null) {
      return;
    }
    event.preventDefault();
    handleMove(index, target, true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateExperienceBullets(bullets);
    if (!validation.ok) {
      setRowErrors(validation.errors);
      return;
    }
    setRowErrors({});
    setBullets(validation.bullets);
    void onSaveBullets(validation.bullets);
  }

  return (
    <form
      noValidate
      data-slot="experience-bullet-editor"
      data-entry-id={entryId}
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-sm border border-border bg-surface p-4"
    >
      <UndoRemovalNotice
        notice={removal.notice}
        onUndo={removal.undo}
        onDismiss={removal.dismiss}
        disabled={saving}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="m-0 text-sm font-medium text-text">Impact bullets</h4>
          <p className="mt-1 mb-0 text-xs text-text-muted">
            Use buttons or <kbd className="rf-kbd">Alt</kbd> + <kbd className="rf-kbd">↑</kbd> /{' '}
            <kbd className="rf-kbd">↓</kbd> to reorder bullets by keyboard.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={saving || bullets.length >= MAX_EXPERIENCE_BULLETS}
          onClick={() => {
            setBullets((prev) => addExperienceBullet(prev));
            setRowErrors({});
          }}
        >
          Add bullet
        </Button>
      </div>

      {bullets.length === 0 ? (
        <p className="m-0 text-xs text-text-muted">No bullets added for this role yet.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {bullets.map((bullet, index) => (
            <li
              key={bullet.id}
              data-slot="experience-bullet-row"
              data-bullet-id={bullet.id}
              className="flex flex-col gap-2 rounded-sm border border-border bg-surface-muted p-3"
            >
              <div className="min-w-0 flex-1">
                <Field
                  label={`Bullet ${index + 1}`}
                  {...(rowErrors[index] ? { error: rowErrors[index] } : {})}
                >
                  {(controlProps) => (
                    <AutoGrowTextarea
                      ref={(node) => {
                        inputRefs.current[index] = node;
                      }}
                      value={bullet.text}
                      disabled={saving}
                      placeholder="Quantified achievement or responsibility..."
                      onChange={(event) => {
                        const nextText = event.target.value;
                        setBullets((prev) => updateExperienceBulletText(prev, bullet.id, nextText));
                        if (rowErrors[index]) {
                          setRowErrors({});
                        }
                      }}
                      onKeyDown={(event) => handleInputKeyDown(index, event)}
                      {...controlProps}
                    />
                  )}
                </Field>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving || index === 0}
                  aria-label={`Move up: bullet ${index + 1}`}
                  onClick={() => handleMove(index, index - 1)}
                >
                  Move up
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving || index === bullets.length - 1}
                  aria-label={`Move down: bullet ${index + 1}`}
                  onClick={() => handleMove(index, index + 1)}
                >
                  Move down
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  aria-label={`Remove bullet ${index + 1}`}
                  onClick={() =>
                    removal.remove(`bullet ${index + 1}`, bullets, () => {
                      setBullets((prev) => removeExperienceBulletById(prev, bullet.id));
                      setRowErrors({});
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save bullets'}
        </Button>
      </div>
    </form>
  );
}
