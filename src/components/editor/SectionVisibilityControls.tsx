import type { ResumeDocument, SectionKey } from '../../modules/core';
import { Button } from '../ui';
import { buildEditorSections } from './editorSections';
import { isSectionHidden } from './sectionVisibilityModel';

export interface SectionVisibilityControlsProps {
  document: ResumeDocument;
  saving: boolean;
  onToggleVisibility: (sectionKey: SectionKey) => void | Promise<void>;
}

export function SectionVisibilityControls({
  document,
  saving,
  onToggleVisibility,
}: SectionVisibilityControlsProps) {
  const sectionLabels = new Map(
    buildEditorSections(document).map((item) => [item.id, item.label] as const),
  );

  return (
    <section
      aria-labelledby="section-visibility-heading"
      data-slot="section-visibility-controls"
      className="rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <h2 id="section-visibility-heading" className="mt-0 mb-1 text-sm font-medium text-text">
        Section visibility
      </h2>
      <p className="mt-0 mb-4 text-xs text-text-muted">
        Hidden sections are omitted from generated output while preserving all stored data.
      </p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {document.sectionOrder.map((key) => {
          const label = sectionLabels.get(key) ?? key;
          const hidden = isSectionHidden(document.hiddenSections, key);
          return (
            <li
              key={key}
              data-section-key={key}
              data-visibility={hidden ? 'hidden' : 'visible'}
              className="flex min-h-10 items-center justify-between gap-3 rounded-sm border border-border bg-surface-muted/50 px-3 py-1 text-xs"
            >
              <span
                className={
                  hidden
                    ? 'truncate text-text-muted line-through'
                    : 'truncate font-medium text-text'
                }
              >
                {label}
                {hidden ? <span className="sr-only"> (hidden)</span> : null}
              </span>
              <Button
                type="button"
                variant={hidden ? 'ghost' : 'secondary'}
                size="sm"
                disabled={saving}
                aria-label={hidden ? `Show ${label} section` : `Hide ${label} section`}
                className="shrink-0"
                onClick={() => void onToggleVisibility(key)}
              >
                {hidden ? 'Show' : 'Hide'}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
