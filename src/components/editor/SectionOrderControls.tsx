import { useState } from 'react';
import type { DragEvent, KeyboardEvent } from 'react';
import type { ResumeDocument, SectionKey } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { ArrowDownIcon, ArrowUpIcon, Button } from '../ui';
import { buildEditorSections } from './editorSections';
import { getKeyboardReorderTargetIndex } from './experienceBulletModel';
import {
  applyRecommendedSectionOrder,
  isRecommendedSectionOrderApplied,
  reorderSections,
} from './sectionOrderModel';

export interface SectionOrderControlsProps {
  document: ResumeDocument;
  saving: boolean;
  onReorderSections: (nextOrder: SectionKey[]) => void | Promise<void>;
  onApplyRecommendedOrder?: (nextOrder: SectionKey[], templateName: string) => void | Promise<void>;
}

export function SectionOrderControls({
  document,
  saving,
  onReorderSections,
  onApplyRecommendedOrder,
}: SectionOrderControlsProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const sectionLabels = new Map(
    buildEditorSections(document).map((item) => [item.id, item.label] as const),
  );
  const order = document.sectionOrder;
  const templateLookup = defaultTemplateRegistry.get(document.layout.templateId);
  const activeTemplateMeta = templateLookup.ok ? templateLookup.template.metadata : null;
  const alreadyRecommended = activeTemplateMeta
    ? isRecommendedSectionOrderApplied(order, activeTemplateMeta.recommendedSectionOrder)
    : true;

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
      className="rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <h2 id="section-order-heading" className="mt-0 mb-1 text-sm font-medium text-text">
        Section order
      </h2>
      <p className="mt-0 mb-3 text-xs text-text-muted">
        Reorder with buttons, <kbd className="rf-kbd">Alt</kbd> + <kbd className="rf-kbd">↑</kbd> /{' '}
        <kbd className="rf-kbd">↓</kbd>, or drag-and-drop. The order persists and applies directly
        to generated source.
      </p>
      {activeTemplateMeta && onApplyRecommendedOrder ? (
        <div
          data-slot="recommended-order-bar"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted/60 px-3 py-2 text-xs"
        >
          <span className="text-text-secondary">
            {alreadyRecommended
              ? `Using the recommended order for ${activeTemplateMeta.name}.`
              : `Saves a snapshot in version history first. Hidden sections stay unchanged.`}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving || alreadyRecommended}
            onClick={() =>
              void onApplyRecommendedOrder(
                applyRecommendedSectionOrder(order, activeTemplateMeta.recommendedSectionOrder),
                activeTemplateMeta.name,
              )
            }
          >
            Apply recommended section order
          </Button>
        </div>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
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
              className="flex min-h-10 items-center justify-between gap-3 rounded-sm border border-border bg-surface-muted/50 px-3 py-1 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="rf-folio w-5 shrink-0 text-right">{index + 1}.</span>
                <span className="truncate font-medium text-text">{label}</span>
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving || index === 0}
                  aria-label={`Move up: ${label}`}
                  onClick={() => handleMove(index, index - 1)}
                >
                  <ArrowUpIcon size={14} />
                  <span className="hidden sm:inline">Move up</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving || index === order.length - 1}
                  aria-label={`Move down: ${label}`}
                  onClick={() => handleMove(index, index + 1)}
                >
                  <ArrowDownIcon size={14} />
                  <span className="hidden sm:inline">Move down</span>
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
