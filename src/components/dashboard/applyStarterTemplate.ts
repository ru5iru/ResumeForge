import type { ResumeDocument, TemplateId } from '../../modules/core';
import type { ResumeRepository } from '../../modules/storage';
import { evaluateTemplateSelection } from '../templates/templateGalleryModel';

export interface StarterTemplateOutcome {
  /** The resume to open: the updated copy when the template was applied, otherwise the original. */
  readonly document: ResumeDocument;
  /** False when the starter template could not be applied and the resume kept its default layout. */
  readonly applied: boolean;
}

/**
 * Applies the template chosen on the Create page to a freshly created blank resume.
 *
 * It reuses the same evaluation as the editor's template switcher, so font size, margins,
 * spacing and unsupported options end up exactly as if the person had switched templates
 * in the editor. The resume already exists before this runs, so a failed update never loses
 * anything: the person simply opens a Classic resume and can pick the template there.
 */
export async function applyStarterTemplate(
  created: ResumeDocument,
  templateId: TemplateId,
  repository: Pick<ResumeRepository, 'update'>,
): Promise<StarterTemplateOutcome> {
  if (templateId === created.layout.templateId) {
    return { document: created, applied: true };
  }
  const evaluation = evaluateTemplateSelection(created, templateId);
  if (evaluation.kind !== 'applied') {
    return { document: created, applied: false };
  }
  const updated = await repository.update(created.id, created.revision, {
    layout: evaluation.nextLayout,
  });
  return updated.ok
    ? { document: updated.value, applied: true }
    : { document: created, applied: false };
}
