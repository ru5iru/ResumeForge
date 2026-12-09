import type { TemplateId } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { Button } from '../ui';
import { SYNTHETIC_TEMPLATE_PREVIEWS } from './templateGalleryModel';

export interface TemplateGalleryProps {
  readonly selectedTemplateId: TemplateId;
  readonly hasCustomSourceOverride?: boolean;
  readonly busy?: boolean;
  readonly warningMessage?: string | null;
  readonly onSelectTemplate: (templateId: TemplateId) => void | Promise<void>;
}

export function TemplateGallery({
  selectedTemplateId,
  hasCustomSourceOverride = false,
  busy = false,
  warningMessage = null,
  onSelectTemplate,
}: TemplateGalleryProps) {
  const templates = defaultTemplateRegistry.list();

  return (
    <div data-slot="template-gallery" className="flex flex-col gap-4">
      {hasCustomSourceOverride ? (
        <p
          role="alert"
          data-slot="custom-source-guard-banner"
          className="m-0 rounded-sm border border-warning bg-surface-muted px-3 py-2 text-xs text-text"
        >
          Custom LaTeX source mode is active. Selecting a template will require explicit
          confirmation before replacing your custom source.
        </p>
      ) : null}

      {warningMessage ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {warningMessage}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {templates.map((meta) => {
          const isSelected = meta.id === selectedTemplateId;
          const preview = SYNTHETIC_TEMPLATE_PREVIEWS[meta.id];

          return (
            <article
              key={meta.id}
              data-slot="template-card"
              data-template-id={meta.id}
              data-selected={isSelected ? 'true' : 'false'}
              className="flex flex-col justify-between gap-3 rounded-md border border-border bg-surface p-4"
            >
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="m-0 text-base font-semibold text-text">{meta.name}</h2>
                  <div className="flex items-center gap-1.5 text-[0.7rem] text-text-muted">
                    <span className="rounded-sm border border-border bg-surface-muted px-1.5 py-0.5">
                      v{meta.version}
                    </span>
                    <span className="rounded-sm border border-border bg-surface-muted px-1.5 py-0.5">
                      {meta.engine}
                    </span>
                  </div>
                </div>
                <p className="mt-0 mb-3 text-xs text-text-muted">{meta.description}</p>

                <div
                  aria-label={`${meta.name} synthetic preview`}
                  data-slot="template-synthetic-preview"
                  className="mb-3 rounded-sm border border-border bg-surface-muted p-3 font-mono text-[0.72rem] text-text"
                >
                  <p className="m-0 font-bold">{preview.sampleName}</p>
                  <p className="mt-0.5 mb-2 text-text-muted">{preview.sampleRole}</p>
                  <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-text-muted">
                    {preview.sampleLines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
                <p className="m-0 text-[0.72rem] text-text-muted">{preview.typographyNote}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <span className="text-xs text-text-muted">Single-column ATS</span>
                <Button
                  type="button"
                  variant={isSelected ? 'secondary' : 'primary'}
                  size="sm"
                  disabled={busy}
                  aria-pressed={isSelected}
                  onClick={() => void onSelectTemplate(meta.id)}
                >
                  {isSelected ? 'Selected' : `Use ${meta.name}`}
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
