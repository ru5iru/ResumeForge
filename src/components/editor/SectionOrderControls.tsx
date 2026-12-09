import { useState } from 'react';
import type { DragEvent, KeyboardEvent } from 'react';
import type { ResumeDocument, SectionKey } from '../../modules/core';
import { Button } from '../ui';
import { buildEditorSections } from './editorSections';
import { getKeyboardReorderTargetIndex } from './experienceBulletModel';
import { reorderSections } from './sectionOrderModel';

export interface SectionOrderControlsProps {
  document: ResumeDocument;
  saving: boolean;
  onReorderSections: (nextOrder: SectionKey[]) => void | Promise<void>;
}

export function SectionOrderControls({
  document,
  saving,
  onReorderSections,
}: SectionOrderControlsProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const sectionLabels = new Map(
    buildEditorSections(document).map((item) => [item.id, item.label] as const),
  );
  const order = document.sectionOrder;

  function handleMove(fromIndex: number, toIndex: number) {
    if (saving || toIndex < 0 || toIndex >= order.length || fromIndex === toIndex) {
      return;
    }
    void onReorderSections(reorderSections(order, fromIndex, toIndex));
  }

  function handleRowKeyDown(index: number, event: KeyboardEvent<HTMLLIElement>) {
    const target = getKeyboardReorderTargetIndex(index, event.key, event.altKey, order.length);
    if (target === null) {
      return;
    }
    event.preventDefault();
    handleMove(index, target);
  }

  function handleDragStart(index: number, event: DragEvent<HTMLLIElement>) {
    if (saving) {
      event.preventDefault();
      return;
    }
    setDragIndex(index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  }

  function handleDrop(targetIndex: number, event: DragEvent<HTMLLIElement>) {
    event.preventDefault();
    const sourceIndex = dragIndex;
    setDragIndex(null);
    if (sourceIndex === null || sourceIndex === targetIndex) {
      return;
    }
    handleMove(sourceIndex, targetIndex);
  }

  return (
    <section
      aria-labelledby="section-order-heading"
      data-slot="section-order-controls"
      className="rounded-md border border-border bg-surface p-4"
    >
      <h3 id="section-order-heading" className="mt-0 mb-1 text-sm font-semibold text-text">
        Section order
      </h3>
      <p className="mt-0 mb-3 text-xs text-text-muted">
        Reorder sections with Move up / Move down, Alt+Arrow keys, or drag-and-drop. The order
        persists and applies directly to generated source.
      </p>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {order.map((key, index) => {
          const label = sectionLabels.get(key) ?? key;
          return (
            <li
              key={key}
              draggable={!saving}
              tabIndex={0}
              data-section-key={key}
              data-order-index={index}
              onKeyDown={(event) => handleRowKeyDown(index, event)}
              onDragStart={(event) => handleDragStart(index, event)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => handleDrop(index, event)}
              onDragEnd={() => setDragIndex(null)}
              className="flex items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted px-2.5 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <span className="font-medium text-text">
                {index + 1}. {label}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving || index === 0}
                  aria-label={`Move ${label} up`}
                  onClick={() => handleMove(index, index - 1)}
                >
                  Move up
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving || index === order.length - 1}
                  aria-label={`Move ${label} down`}
                  onClick={() => handleMove(index, index + 1)}
                >
                  Move down
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
