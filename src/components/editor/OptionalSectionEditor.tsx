import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { BulletItem, CustomSection } from '../../modules/core';
import { Button, Field, Input, AutoGrowTextarea } from '../ui';
import {
  addOptionalItem,
  MAX_CUSTOM_SECTION_ENTRIES,
  MAX_OPTIONAL_ITEMS,
  removeOptionalItemById,
  updateOptionalItemText,
  validateCustomSectionsList,
  validateOptionalItemList,
  type OptionalListSectionKind,
} from './optionalSectionModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { useUnsavedInput, hasTypedChanges } from './unsavedInput';

const SECTION_META: Record<
  OptionalListSectionKind,
  { readonly heading: string; readonly itemLabel: string; readonly placeholder: string }
> = {
  achievements: {
    heading: 'Achievements',
    itemLabel: 'Achievement',
    placeholder: 'e.g. Winner, Systems Engineering Excellence Award (2024)',
  },
  languages: {
    heading: 'Languages',
    itemLabel: 'Language',
    placeholder: 'e.g. English (Native), Japanese (JLPT N2)',
  },
  publications: {
    heading: 'Publications',
    itemLabel: 'Publication',
    placeholder: 'e.g. Deterministic Client-Side Document Pipelines, 2025',
  },
};

export interface OptionalSectionEditorProps {
  kind: OptionalListSectionKind;
  initialItems: readonly BulletItem[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveItems: (items: BulletItem[]) => void | Promise<void>;
  onDraftChange?: (items: BulletItem[]) => void;
  onAddCustomSection?: () => void | Promise<void>;
}

export function OptionalSectionEditor({
  kind,
  initialItems,
  saving,
  statusMessage,
  errorMessage,
  onSaveItems,
  onDraftChange,
  onAddCustomSection,
}: OptionalSectionEditorProps) {
  const [items, setItems] = useState<BulletItem[]>(() => initialItems.map((item) => ({ ...item })));
  const [validationError, setValidationError] = useState<string | null>(null);
  const removal = useRemovalUndo<BulletItem[]>(setItems);
  const meta = SECTION_META[kind];
  const [initialSnapshot] = useState(() => items);
  const liveResult = hasTypedChanges(items, initialSnapshot)
    ? validateOptionalItemList(kind, items)
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? liveResult.error : null);

  const mountedRef = useRef(false);
  const lastDraftRef = useRef<string>(JSON.stringify(initialItems));

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!onDraftChange) {
      return;
    }
    const result = validateOptionalItemList(kind, items);
    if (!result.ok) {
      return;
    }
    const serialized = JSON.stringify(result.items);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(result.items);
  }, [items, kind, onDraftChange]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateOptionalItemList(kind, items);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    setItems(result.items);
    void onSaveItems(result.items);
  }

  const displayedError = validationError ?? errorMessage;

  return (
    <section
      aria-labelledby={`optional-${kind}-heading`}
      data-slot="optional-section-editor"
      data-section-kind={kind}
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`optional-${kind}-heading`} className="mt-0 mb-1 text-lg font-semibold text-text">
            {meta.heading}
          </h2>
          <p className="m-0 text-sm text-text-muted">
            All entries are preserved verbatim without discarding unrecognized text.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={saving || items.length >= MAX_OPTIONAL_ITEMS}
            onClick={() => {
              setItems((prev) => addOptionalItem(prev));
              setValidationError(null);
            }}
          >
            Add {meta.itemLabel.toLowerCase()}
          </Button>
          {onAddCustomSection ? (
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => void onAddCustomSection()}
            >
              Add custom section
            </Button>
          ) : null}
        </div>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
        <UndoRemovalNotice
          notice={removal.notice}
          onUndo={removal.undo}
          onDismiss={removal.dismiss}
          disabled={saving}
        />
        {items.length === 0 ? (
          <p className="m-0 text-xs text-text-muted">No {meta.heading.toLowerCase()} added yet.</p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {items.map((item, index) => (
              <li key={item.id} data-item-id={item.id} className="flex flex-col gap-2">
                <div className="min-w-0 flex-1">
                  <Field label={`${meta.itemLabel} ${index + 1}`}>
                    {(controlProps) => (
                      <AutoGrowTextarea
                        value={item.text}
                        disabled={saving}
                        placeholder={meta.placeholder}
                        onChange={(event) => {
                          const nextText = event.target.value;
                          setItems((prev) => updateOptionalItemText(prev, item.id, nextText));
                        }}
                        {...controlProps}
                      />
                    )}
                  </Field>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  aria-label={`Remove ${meta.itemLabel.toLowerCase()} ${index + 1}`}
                  onClick={() =>
                    removal.remove(`${meta.itemLabel.toLowerCase()} ${index + 1}`, items, () =>
                      setItems((prev) => removeOptionalItemById(prev, item.id)),
                    )
                  }
                >
                  Remove
                </Button>
              </li>
            ))}
          </ol>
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
            {saving ? 'Saving…' : `Save ${meta.heading.toLowerCase()}`}
          </Button>
        </div>
      </form>
    </section>
  );
}

export interface CustomSectionEditorProps {
  section: CustomSection;
  allCustomSections: readonly CustomSection[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveCustomSections: (nextCustomSections: CustomSection[]) => void | Promise<void>;
  onDraftChange?: (nextCustomSections: CustomSection[]) => void;
  onRemoveCustomSection: (customSectionId: string) => void | Promise<void>;
}

export function CustomSectionEditor({
  section,
  allCustomSections,
  saving,
  statusMessage,
  errorMessage,
  onSaveCustomSections,
  onDraftChange,
  onRemoveCustomSection,
}: CustomSectionEditorProps) {
  const [heading, setHeading] = useState(section.heading);
  const [entries, setEntries] = useState<BulletItem[]>(() =>
    section.entries.map((entry) => ({ ...entry })),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const removal = useRemovalUndo<BulletItem[]>(setEntries);
  const [initialSnapshot] = useState(() => [heading, entries]);
  const liveResult = hasTypedChanges([heading, entries], initialSnapshot)
    ? validateCustomSectionsList(
        allCustomSections.map((item) =>
          item.id === section.id ? { ...item, heading, entries } : item,
        ),
      )
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? liveResult.error : null);

  const mountedRef = useRef(false);
  const lastDraftRef = useRef<string>(JSON.stringify(allCustomSections));

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!onDraftChange) {
      return;
    }
    const updatedList = allCustomSections.map((item) =>
      item.id === section.id ? { ...item, heading, entries } : item,
    );
    const result = validateCustomSectionsList(updatedList);
    if (!result.ok) {
      return;
    }
    const serialized = JSON.stringify(result.customSections);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(result.customSections);
  }, [allCustomSections, entries, heading, onDraftChange, section.id]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updatedList = allCustomSections.map((item) =>
      item.id === section.id ? { ...item, heading, entries } : item,
    );
    const result = validateCustomSectionsList(updatedList);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    void onSaveCustomSections(result.customSections);
  }

  const displayedError = validationError ?? errorMessage;

  return (
    <section
      aria-labelledby={`custom-section-${section.id}-heading`}
      data-slot="custom-section-editor"
      data-custom-section-id={section.id}
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id={`custom-section-${section.id}-heading`}
            className="mt-0 mb-1 text-lg font-semibold text-text"
          >
            {heading.trim() || 'Custom section'}
          </h2>
          <p className="m-0 text-sm text-text-muted">
            Custom and imported unrecognized sections preserve all entries verbatim.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={saving}
          onClick={() => void onRemoveCustomSection(section.id)}
        >
          Remove custom section
        </Button>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <UndoRemovalNotice
          notice={removal.notice}
          onUndo={removal.undo}
          onDismiss={removal.dismiss}
          disabled={saving}
        />
        <Field label="Section heading">
          {(controlProps) => (
            <Input
              value={heading}
              disabled={saving}
              placeholder="e.g. Patents, Volunteering, Additional Information"
              onChange={(event) => setHeading(event.target.value)}
              {...controlProps}
            />
          )}
        </Field>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text">Entries</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving || entries.length >= MAX_CUSTOM_SECTION_ENTRIES}
              onClick={() =>
                setEntries((prev) => addOptionalItem(prev, '', MAX_CUSTOM_SECTION_ENTRIES))
              }
            >
              Add entry
            </Button>
          </div>
          {entries.length === 0 ? (
            <p className="m-0 text-xs text-text-muted">No entries in this custom section yet.</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {entries.map((entry, index) => (
                <li key={entry.id} data-item-id={entry.id} className="flex flex-col gap-2">
                  <div className="min-w-0 flex-1">
                    <Field label={`Entry ${index + 1}`}>
                      {(controlProps) => (
                        <AutoGrowTextarea
                          value={entry.text}
                          disabled={saving}
                          placeholder="Custom section line..."
                          onChange={(event) => {
                            const nextText = event.target.value;
                            setEntries((prev) => updateOptionalItemText(prev, entry.id, nextText));
                          }}
                          {...controlProps}
                        />
                      )}
                    </Field>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      removal.remove(`entry ${index + 1}`, entries, () =>
                        setEntries((prev) => removeOptionalItemById(prev, entry.id)),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </div>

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
            {saving ? 'Saving…' : 'Save custom section'}
          </Button>
        </div>
      </form>
    </section>
  );
}
