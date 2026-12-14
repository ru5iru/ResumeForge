import { useState } from 'react';
import type { TemplateId } from '../../modules/core';
import { cn } from '../ui';
import type { SyntheticTemplatePreview } from './templateGalleryModel';
import { templatePreviewUrl } from './templatePreviewUrl';

export interface SpecimenClasses {
  readonly sheet: string;
  readonly name: string;
  readonly role: string;
  readonly list: string;
}

export interface TemplatePreviewProps {
  readonly templateId: TemplateId;
  readonly templateName: string;
  readonly specimenClasses: SpecimenClasses;
  readonly fallback: SyntheticTemplatePreview;
}

/**
 * Shows page 1 of the real compiled sample resume for a template. If the image cannot load
 * (for example a stripped deployment), a clearly labelled drawn specimen is shown instead.
 */
export function TemplatePreview({
  templateId,
  templateName,
  specimenClasses,
  fallback,
}: TemplatePreviewProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="mb-3 rounded-sm border border-border bg-surface-muted p-3">
      {failed ? (
        <div
          aria-label={`${templateName} synthetic preview`}
          data-slot="template-synthetic-preview"
          className={cn(
            'rounded-xs border border-border bg-surface p-4 shadow-sm',
            specimenClasses.sheet,
          )}
        >
          <p className={cn('m-0', specimenClasses.name)}>{fallback.sampleName}</p>
          <p className={cn('mt-0.5', specimenClasses.role)}>{fallback.sampleRole}</p>
          <ul className={cn('m-0 flex list-none flex-col p-0', specimenClasses.list)}>
            {fallback.sampleLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : (
        <img
          src={templatePreviewUrl(templateId)}
          alt={`${templateName} template: first page of a compiled sample resume`}
          data-slot="template-compiled-preview"
          width={420}
          height={594}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="block h-auto w-full rounded-xs border border-border bg-white shadow-sm"
        />
      )}
    </div>
  );
}
