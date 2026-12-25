import type { TemplateId } from '../../modules/core';
import { defaultTemplateRegistry, type TemplateRegistry } from '../../modules/templates';
import { Button, cn } from '../ui';
import { TemplatePreview } from './TemplatePreview';

export interface TemplateGalleryProps {
  readonly selectedTemplateId: TemplateId | null;
  readonly hasCustomSourceOverride?: boolean;
  readonly busy?: boolean;
  /** Disables every Use button, e.g. until a target resume is chosen (RF-320). */
  readonly applyDisabled?: boolean;
  readonly warningMessage?: string | null;
  readonly registry?: TemplateRegistry;
  readonly onSelectTemplate: (templateId: TemplateId) => void | Promise<void>;
}

export function TemplateGallery({
  selectedTemplateId,
  hasCustomSourceOverride = false,
  busy = false,
  applyDisabled = false,
  warningMessage = null,
  registry = defaultTemplateRegistry,
  onSelectTemplate,
}: TemplateGalleryProps) {
  const templates = registry.list();

  return (
    <div data-slot="template-gallery" className="flex flex-col gap-4">
      {hasCustomSourceOverride ? (
        <p
          role="alert"
          data-slot="custom-source-guard-banner"
          className="m-0 rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
        >
          Custom LaTeX source mode is active. Selecting a template will require explicit
          confirmation before replacing your custom source.
        </p>
      ) : null}

      {warningMessage ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-4 py-3 text-xs text-danger"
        >
          {warningMessage}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 min-[1800px]:grid-cols-5 min-[2300px]:grid-cols-7">
        {templates.map((meta) => {
          const isSelected = meta.id === selectedTemplateId;
          const preview = meta.syntheticPreview;
          const specimen = meta.specimenClasses;

          return (
            <article
              key={meta.id}
              data-slot="template-card"
              data-template-id={meta.id}
              data-selected={isSelected ? 'true' : 'false'}
              className={cn(
                'rf-interactive flex flex-col justify-between gap-4 rounded-md border p-5 shadow-sm hover:shadow-md',
                isSelected
                  ? 'border-accent bg-surface ring-2 ring-accent'
                  : 'border-border bg-surface hover:border-accent-border',
              )}
            >
              <div>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="m-0 text-base font-medium text-text">{meta.name}</h2>
                </div>
                <p className="mt-0 mb-3 text-xs text-text-secondary">{meta.description}</p>

                <TemplatePreview
                  templateId={meta.id}
                  templateName={meta.name}
                  specimenClasses={specimen}
                  fallback={preview}
                />
                <p className="m-0 text-xs text-text-muted">{preview.typographyNote}</p>
                <dl
                  data-slot="template-guidance"
                  className="mt-2.5 mb-0 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 border-t border-border/70 pt-2 text-xs"
                >
                  <dt className="font-medium text-text-secondary">Best for</dt>
                  <dd className="m-0 text-text">{meta.bestFor}</dd>
                  <dt className="font-medium text-text-secondary">Length</dt>
                  <dd className="m-0 text-text">{meta.typicalLength}</dd>
                  <dt className="font-medium text-text-secondary">Density</dt>
                  <dd className="m-0 capitalize text-text">{meta.density}</dd>
                </dl>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <span className="rf-folio">
                  {meta.singleColumn ? 'Single-column ATS' : 'Two-column layout'}
                </span>
                <Button
                  type="button"
                  variant={isSelected ? 'primary' : 'secondary'}
                  size="sm"
                  disabled={busy || applyDisabled}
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
