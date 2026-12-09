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
      className="rounded-md border border-border bg-surface p-4"
    >
      <h3 id="section-visibility-heading" className="mt-0 mb-1 text-sm font-semibold text-text">
        Section visibility
      </h3>
      <p className="mt-0 mb-3 text-xs text-text-muted">
        Hidden sections are omitted from generated output while preserving all stored data.
      </p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {document.sectionOrder.map((key) => {
          const label = sectionLabels.get(key) ?? key;
          const hidden = isSectionHidden(document.hiddenSections, key);
          return (
            <li
              key={key}
              data-section-key={key}
              data-visibility={hidden ? 'hidden' : 'visible'}
              className="flex items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted px-2.5 py-1.5 text-xs"
            >
              <span className={hidden ? 'text-text-muted line-through' : 'font-medium text-text'}>
                {label}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                aria-pressed={hidden}
                aria-label={hidden ? `Show ${label} section` : `Hide ${label} section`}
                onClick={() => void onToggleVisibility(key)}
              >
                {hidden ? 'Hidden' : 'Visible'}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
