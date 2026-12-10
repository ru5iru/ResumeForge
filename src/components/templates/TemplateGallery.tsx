import type { TemplateId } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { Button, cn } from '../ui';
import { SYNTHETIC_TEMPLATE_PREVIEWS } from './templateGalleryModel';

export interface TemplateGalleryProps {
  readonly selectedTemplateId: TemplateId;
  readonly hasCustomSourceOverride?: boolean;
  readonly busy?: boolean;
  readonly warningMessage?: string | null;
  readonly onSelectTemplate: (templateId: TemplateId) => void | Promise<void>;
}

const SPECIMEN_STYLES: Record<
  TemplateId,
  {
    readonly sheet: string;
    readonly name: string;
    readonly role: string;
    readonly list: string;
  }
> = {
  classic: {
    sheet: 'font-serif text-center',
    name: 'text-sm font-medium text-text tracking-normal',
    role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
    list: 'text-left text-xs text-text-secondary space-y-1',
  },
  modern: {
    sheet: 'font-sans text-left',
    name: 'text-sm font-medium text-accent',
    role: 'text-xs text-text-secondary border-b border-accent/35 pb-2 mb-2',
    list: 'text-xs text-text-secondary space-y-1',
  },
  professional: {
    sheet: 'font-serif text-left',
    name: 'text-sm font-medium tracking-wide text-text',
    role: 'text-xs text-text-secondary border-b border-border-strong pb-2 mb-2',
    list: 'text-xs text-text-secondary space-y-1 [font-variant-caps:small-caps]',
  },
  academic: {
    sheet: 'font-serif text-left',
    name: 'text-sm font-medium text-text',
    role: 'text-xs text-text-secondary border-b border-border pb-2 mb-2',
    list: 'text-xs text-text-secondary space-y-1 tabular-nums',
  },
};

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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {templates.map((meta) => {
          const isSelected = meta.id === selectedTemplateId;
          const preview = SYNTHETIC_TEMPLATE_PREVIEWS[meta.id];
          const specimen = SPECIMEN_STYLES[meta.id];

          return (
            <article
              key={meta.id}
              data-slot="template-card"
              data-template-id={meta.id}
              data-selected={isSelected ? 'true' : 'false'}
              className={cn(
                'flex flex-col justify-between gap-4 rounded-md border bg-surface p-5 shadow-sm',
                isSelected ? 'border-accent' : 'border-border',
              )}
            >
              <div>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="m-0 text-base font-medium text-text">{meta.name}</h2>
                  <span className="rf-folio">
                    v{meta.version} · {meta.engine}
                  </span>
                </div>
                <p className="mt-0 mb-4 text-xs text-text-secondary">{meta.description}</p>

                {/* Specimen sheet resting on drafting mat */}
                <div className="mb-3 rounded-sm border border-border bg-surface-muted p-3">
                  <div
                    aria-label={`${meta.name} synthetic preview`}
                    data-slot="template-synthetic-preview"
                    className={cn(
                      'rounded-xs border border-border bg-surface p-4 shadow-sm',
                      specimen.sheet,
                    )}
                  >
                    <p className={cn('m-0', specimen.name)}>{preview.sampleName}</p>
                    <p className={cn('mt-0.5', specimen.role)}>{preview.sampleRole}</p>
                    <ul className={cn('m-0 flex list-none flex-col p-0', specimen.list)}>
                      {preview.sampleLines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="m-0 text-xs text-text-muted">{preview.typographyNote}</p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <span className="rf-folio">Single-column ATS</span>
                <Button
                  type="button"
                  variant={isSelected ? 'primary' : 'secondary'}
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
