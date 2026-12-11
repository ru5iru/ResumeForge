import type { TemplateId } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { Button } from '../ui';

export interface InlineTemplateSelectorProps {
  readonly selectedTemplateId: TemplateId;
  readonly busy?: boolean | undefined;
  readonly hasCustomSourceOverride?: boolean | undefined;
  readonly warningMessage?: string | null | undefined;
  readonly onSelectTemplate: (templateId: TemplateId) => void;
}

export function InlineTemplateSelector({
  selectedTemplateId,
  busy = false,
  hasCustomSourceOverride = false,
  warningMessage = null,
  onSelectTemplate,
}: InlineTemplateSelectorProps) {
  const templates = defaultTemplateRegistry.list();
  const activeMeta = templates.find((meta) => meta.id === selectedTemplateId) ?? templates[0];

  return (
    <section
      aria-label="Template switcher"
      data-slot="inline-template-selector"
      className="flex flex-col gap-2.5 rounded-md border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="m-0 text-sm font-medium text-text">Template</h2>
          {activeMeta ? (
            <span className="rf-folio">
              v{activeMeta.version} · {activeMeta.engine}
            </span>
          ) : null}
        </div>
        <div
          role="group"
          aria-label="Select resume template"
          className="flex flex-wrap items-center gap-1.5"
        >
          {templates.map((meta) => {
            const isSelected = meta.id === selectedTemplateId;
            return (
              <Button
                key={meta.id}
                type="button"
                variant={isSelected ? 'primary' : 'secondary'}
                size="sm"
                disabled={busy}
                aria-pressed={isSelected}
                data-template-option={meta.id}
                onClick={() => onSelectTemplate(meta.id)}
              >
                {meta.name}
              </Button>
            );
          })}
        </div>
      </div>

      {activeMeta ? (
        <p className="m-0 text-xs text-text-secondary">{activeMeta.description}</p>
      ) : null}

      {hasCustomSourceOverride ? (
        <p
          role="status"
          data-slot="inline-template-custom-note"
          className="m-0 rounded-sm border border-warning/40 bg-warning-bg px-3 py-2 text-xs text-text"
        >
          Custom LaTeX source mode is active. Switching templates will not overwrite your custom
          source automatically.
        </p>
      ) : null}

      {warningMessage ? (
        <p
          role="alert"
          data-slot="inline-template-warning"
          className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {warningMessage}
        </p>
      ) : null}
    </section>
  );
}
