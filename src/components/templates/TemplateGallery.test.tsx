import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import type { SourceOverride } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { TemplateGallery } from './TemplateGallery';
import { evaluateTemplateSelection } from './templateGalleryModel';

describe('TemplateGallery & evaluateTemplateSelection (RF-097)', () => {
  it('updates template layout metadata in IndexedDB without mutating any resume content', async () => {
    const created = await resumeRepository.create({ title: 'Template Switch Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const populated = await resumeRepository.update(created.value.id, created.value.revision, {
      contact: { fullName: 'Jordan Taylor', links: [] },
      summary: 'Preserved summary text.',
    });
    expect(populated.ok).toBe(true);
    if (!populated.ok) return;

    const outcome = evaluateTemplateSelection(populated.value, 'academic');
    expect(outcome.kind).toBe('applied');
    if (outcome.kind !== 'applied') return;

    const switched = await resumeRepository.update(populated.value.id, populated.value.revision, {
      layout: outcome.nextLayout,
    });
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;

    expect(switched.value.layout.templateId).toBe('academic');
    expect(switched.value.layout.templateVersion).toBe('1.0.0');
    // Zero resume content mutated
    expect(switched.value.contact).toEqual(populated.value.contact);
    expect(switched.value.summary).toBe('Preserved summary text.');
    expect(switched.value.sectionOrder).toEqual(populated.value.sectionOrder);
  });

  it('refuses to silently override active custom LaTeX source mode', () => {
    const doc = createEmptyResumeDocument('Custom Source Resume');
    const customOverride: SourceOverride = {
      resumeId: doc.id,
      mode: 'custom',
      detached: true,
      source: '\\documentclass{article}\\begin{document}Custom\\end{document}',
      baseRevision: doc.revision,
      baseHash: 'a'.repeat(64),
      updatedAt: '2026-04-01T10:00:00.000Z',
    };

    const outcome = evaluateTemplateSelection(doc, 'modern', customOverride);
    expect(outcome.kind).toBe('requires_custom_source_confirmation');
    if (outcome.kind === 'requires_custom_source_confirmation') {
      expect(outcome.targetTemplateId).toBe('modern');
      expect(outcome.reason).toContain('custom LaTeX source');
    }
  });

  it('renders all four template cards with compiled previews and custom-source guard banner', () => {
    const html = renderToStaticMarkup(
      <TemplateGallery
        selectedTemplateId="modern"
        hasCustomSourceOverride
        onSelectTemplate={() => {}}
      />,
    );

    expect(html).toContain('data-slot="template-gallery"');
    expect(html).toContain('data-slot="custom-source-guard-banner"');
    expect(html).toContain('data-template-id="classic"');
    expect(html).toContain('data-template-id="modern" data-selected="true"');
    expect(html).toContain('data-template-id="professional"');
    expect(html).toContain('data-template-id="academic"');
    expect(html.match(/data-slot="template-compiled-preview"/g)).toHaveLength(4);
    expect(html).toContain('/template-previews/classic.png');
    expect(html).toContain('first page of a compiled sample resume');
    expect(html).not.toContain('v1.0.0');
    expect(html).not.toContain('pdflatex');
  });
});
