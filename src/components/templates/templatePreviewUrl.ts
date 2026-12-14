import type { TemplateId } from '../../modules/core';

/** Path of the committed thumbnail generated from the real compiled PDF (RF-211). */
export function templatePreviewUrl(templateId: TemplateId): string {
  return `${import.meta.env.BASE_URL}template-previews/${templateId}.png`;
}
