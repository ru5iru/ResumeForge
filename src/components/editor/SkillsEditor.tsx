import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { SkillCategory } from '../../modules/core';
import { Button, Field, Input } from '../ui';
import { getKeyboardReorderTargetIndex } from './experienceBulletModel';
import {
  addSkillCategory,
  addSkillItem,
  MAX_SKILL_CATEGORIES,
  MAX_SKILLS_PER_CATEGORY,
  moveSkillCategory,
  moveSkillItem,
  removeSkillCategoryById,
  removeSkillItemById,
  updateSkillCategoryLabel,
  updateSkillItemText,
  validateSkillsSection,
} from './skillsEditorModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { firstErrorMessage, useUnsavedInput, hasTypedChanges } from './unsavedInput';

export interface SkillsEditorProps {
  initialCategories: readonly SkillCategory[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveSkills: (skills: SkillCategory[]) => void | Promise<void>;
  onDraftChange?: (skills: SkillCategory[]) => void;
}

export function SkillsEditor({
  initialCategories,
  saving,
  statusMessage,
  errorMessage,
  onSaveSkills,
  onDraftChange,
}: SkillsEditorProps) {
  const [categories, setCategories] = useState<SkillCategory[]>(() =>
    initialCategories.map((cat) => ({
      ...cat,
      items: cat.items.map((item) => ({ ...item })),
    })),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const removal = useRemovalUndo<SkillCategory[]>(setCategories);
  const [initialSnapshot] = useState(() => categories);
  const liveResult = hasTypedChanges(categories, initialSnapshot)
    ? validateSkillsSection(categories)
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? firstErrorMessage(liveResult) : null);

  const mountedRef = useRef(false);
  const lastDraftRef = useRef<string>(JSON.stringify(initialCategories));

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!onDraftChange) {
      return;
    }
    const result = validateSkillsSection(categories);
    if (!result.ok) {
      return;
    }
    const serialized = JSON.stringify(result.skills);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(result.skills);
  }, [categories, onDraftChange]);

  function handleSkillKeyDown(
    categoryId: string,
    itemIndex: number,
    itemCount: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    const target = getKeyboardReorderTargetIndex(itemIndex, event.key, event.altKey, itemCount);
    if (target === null) {
      return;
    }
    event.preventDefault();
    setCategories((prev) => moveSkillItem(prev, categoryId, itemIndex, target));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateSkillsSection(categories);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    setCategories(result.skills);
    void onSaveSkills(result.skills);
  }

  const displayedError = validationError ?? errorMessage;

  return (
    <section
      aria-labelledby="skills-editor-heading"
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="skills-editor-heading" className="mt-0 mb-1 text-lg font-semibold text-text">
            Skills
          </h2>
          <p className="m-0 text-sm text-text-muted">
            Organize skills into categories. Technical punctuation (such as C++, C#, .NET, Node.js,
            CI/CD) is preserved verbatim. Use Move up / Move down or Alt+Arrow keys to reorder.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={saving || categories.length >= MAX_SKILL_CATEGORIES}
          onClick={() => {
            setCategories((prev) => addSkillCategory(prev));
            setValidationError(null);
          }}
        >
          Add category
        </Button>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <UndoRemovalNotice
          notice={removal.notice}
          onUndo={removal.undo}
          onDismiss={removal.dismiss}
          disabled={saving}
        />
        {categories.length === 0 ? (
          <div
            data-slot="skills-empty-state"
            className="rounded-sm border border-dashed border-border bg-surface-muted p-6 text-center"
          >
            <p className="mt-0 mb-1 text-sm font-medium text-text">No skill categories added.</p>
            <p className="m-0 text-xs text-text-muted">
              Select &ldquo;Add category&rdquo; to group languages, frameworks, or tools.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {categories.map((category, categoryIndex) => (
              <article
                key={category.id}
                data-slot="skill-category-card"
                data-category-id={category.id}
                className="flex flex-col gap-3 rounded-md border border-border bg-surface-muted p-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="min-w-0 flex-1">
                    <Field label={`Category ${categoryIndex + 1} label`}>
                      {(controlProps) => (
                        <Input
                          value={category.label}
                          disabled={saving}
                          placeholder="e.g. Languages & Frameworks"
                          onChange={(event) => {
                            const nextLabel = event.target.value;
                            setCategories((prev) =>
                              updateSkillCategoryLabel(prev, category.id, nextLabel),
                            );
                          }}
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
                      disabled={saving || categoryIndex === 0}
                      aria-label={`Move up: category ${categoryIndex + 1}`}
                      onClick={() =>
                        setCategories((prev) =>
                          moveSkillCategory(prev, categoryIndex, categoryIndex - 1),
                        )
                      }
                    >
                      Move up
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || categoryIndex === categories.length - 1}
                      aria-label={`Move down: category ${categoryIndex + 1}`}
                      onClick={() =>
                        setCategories((prev) =>
                          moveSkillCategory(prev, categoryIndex, categoryIndex + 1),
                        )
                      }
                    >
                      Move down
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      aria-label={`Remove category ${categoryIndex + 1}`}
                      onClick={() =>
                        removal.remove(`skill category ${categoryIndex + 1}`, categories, () =>
                          setCategories((prev) => removeSkillCategoryById(prev, category.id)),
                        )
                      }
                    >
                      Remove category
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 rounded-sm border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text">Skill items</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || category.items.length >= MAX_SKILLS_PER_CATEGORY}
                      onClick={() => setCategories((prev) => addSkillItem(prev, category.id))}
                    >
                      Add skill
                    </Button>
                  </div>

                  {category.items.length === 0 ? (
                    <p className="m-0 text-xs text-text-muted">No skills in this category yet.</p>
                  ) : (
                    <ol className="m-0 flex list-none flex-col gap-2 p-0">
                      {category.items.map((item, itemIndex) => (
                        <li
                          key={item.id}
                          data-slot="skill-item-row"
                          data-skill-id={item.id}
                          className="flex flex-col gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <Field label={`Skill ${itemIndex + 1}`}>
                              {(controlProps) => (
                                <Input
                                  value={item.text}
                                  disabled={saving}
                                  placeholder="e.g. C++, C#, .NET, Node.js"
                                  onChange={(event) => {
                                    const nextText = event.target.value;
                                    setCategories((prev) =>
                                      updateSkillItemText(prev, category.id, item.id, nextText),
                                    );
                                  }}
                                  onKeyDown={(event) =>
                                    handleSkillKeyDown(
                                      category.id,
                                      itemIndex,
                                      category.items.length,
                                      event,
                                    )
                                  }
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
                              disabled={saving || itemIndex === 0}
                              aria-label={`Move up: skill ${itemIndex + 1}`}
                              onClick={() =>
                                setCategories((prev) =>
                                  moveSkillItem(prev, category.id, itemIndex, itemIndex - 1),
                                )
                              }
                            >
                              Move up
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={saving || itemIndex === category.items.length - 1}
                              aria-label={`Move down: skill ${itemIndex + 1}`}
                              onClick={() =>
                                setCategories((prev) =>
                                  moveSkillItem(prev, category.id, itemIndex, itemIndex + 1),
                                )
                              }
                            >
                              Move down
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={saving}
                              aria-label={`Remove skill ${itemIndex + 1}`}
                              onClick={() =>
                                removal.remove(`skill ${itemIndex + 1}`, categories, () =>
                                  setCategories((prev) =>
                                    removeSkillItemById(prev, category.id, item.id),
                                  ),
                                )
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {displayedError ? (
          <p
            role="alert"
            className="m-0 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
          >
            {displayedError}
          </p>
        ) : null}

        {statusMessage ? (
          <p role="status" className="m-0 text-xs font-medium text-success">
            {statusMessage}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save skills'}
          </Button>
        </div>
      </form>
    </section>
  );
}
