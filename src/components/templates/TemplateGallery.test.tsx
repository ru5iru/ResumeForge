import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import type { SourceOverride } from '../../modules/core';
import {
  BUILTIN_TEMPLATES,
  createTemplateRegistry,
  defaultTemplateRegistry,
  type ResumeTemplateDefinition,
} from '../../modules/templates';
import { resumeRepository } from '../../modules/storage';
import { TemplateGallery } from './TemplateGallery';
import { evaluateTemplateSelection } from './templateGalleryModel';

describe('TemplateGallery & evaluateTemplateSelection (RF-097, RF-266)', () => {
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

  it('renders every registered template card from the registry with compiled previews and custom-source guard banner', () => {
    const registered = defaultTemplateRegistry.list();
    const html = renderToStaticMarkup(
      <TemplateGallery
        selectedTemplateId="modern"
        hasCustomSourceOverride
        onSelectTemplate={() => {}}
      />,
    );

    expect(html).toContain('data-slot="template-gallery"');
    expect(html).toContain('data-slot="custom-source-guard-banner"');
    for (const meta of registered) {
      const selectedAttr = meta.id === 'modern' ? 'true' : 'false';
      expect(html).toContain(`data-template-id="${meta.id}" data-selected="${selectedAttr}"`);
      expect(html).toContain(meta.bestFor);
      expect(html).toContain(meta.typicalLength);
    }
    expect(html.match(/data-slot="template-guidance"/g)).toHaveLength(registered.length);
    expect(html.match(/data-slot="template-compiled-preview"/g)).toHaveLength(registered.length);
    expect(html).toContain('/template-previews/classic.png');
    expect(html).toContain('first page of a compiled sample resume');
    expect(html).not.toContain('v1.0.0');
    expect(html).not.toContain('pdflatex');
  });

  it('automatically renders a newly registered stub template card without touching TemplateGallery', () => {
    const stubId = 'stub-extra' as unknown as import('../../modules/core').TemplateId;
    const stubTemplate: ResumeTemplateDefinition = {
      metadata: {
        id: stubId,
        version: '1.0.0',
        name: 'Stub Extra',
        description: 'Synthetic stub template registered in test only.',
        engine: 'pdflatex',
        requiredPackages: ['fontenc', 'inputenc', 'lmodern', 'geometry', 'hyperref'],
        singleColumn: true,
        recommendedMaxPages: 1,
        bestFor: 'Stub test roles',
        typicalLength: '1 page',
        density: 'compact',
        recommendedSectionOrder: ['summary', 'experience'],
        syntheticPreview: {
          id: stubId,
          sampleName: 'Stub Person',
          sampleRole: 'Stub Role',
          typographyNote: 'Stub typography note',
          sampleLines: ['STUB LINE'],
        },
        specimenClasses: {
          sheet: 'font-sans text-left',
          name: 'text-sm',
          role: 'text-xs',
          list: 'text-xs',
        },
      },
      render(doc) {
        return {
          templateId: stubId,
          templateVersion: '1.0.0',
          engine: 'pdflatex',
          source: `% ${doc.title}`,
        };
      },
    };

    const customRegistry = createTemplateRegistry([...BUILTIN_TEMPLATES, stubTemplate]);
    const html = renderToStaticMarkup(
      <TemplateGallery
        selectedTemplateId="classic"
        registry={customRegistry}
        onSelectTemplate={() => {}}
      />,
    );

    expect(html).toContain('data-template-id="stub-extra"');
    expect(html).toContain('Use Stub Extra');
    expect(html).toContain('/template-previews/stub-extra.png');
    expect(html.match(/data-slot="template-compiled-preview"/g)).toHaveLength(
      BUILTIN_TEMPLATES.length + 1,
    );
  });
});

describe('TemplateGallery apply gating and layout label (RF-320)', () => {
  const noop = () => undefined;

  it('disables every Use button while applyDisabled and marks none as selected without a target', () => {
    const html = renderToStaticMarkup(
      <TemplateGallery selectedTemplateId={null} applyDisabled onSelectTemplate={noop} />,
    );
    const buttons = html.match(/<button[^>]*>Use [^<]+<\/button>/g) ?? [];
    expect(buttons.length).toBe(defaultTemplateRegistry.list().length);
    for (const button of buttons) expect(button).toContain('disabled=""');
    expect(html).not.toContain('>Selected<');
  });

  it('enables Use buttons by default and labels two-column templates honestly', () => {
    const html = renderToStaticMarkup(
      <TemplateGallery selectedTemplateId="classic" onSelectTemplate={noop} />,
    );
    const buttons = html.match(/<button[^>]*>Use [^<]+<\/button>/g) ?? [];
    for (const button of buttons) expect(button).not.toContain('disabled=""');
    const twoColumn = defaultTemplateRegistry.list().filter((m) => !m.singleColumn).length;
    expect(twoColumn).toBeGreaterThan(0);
    expect(html.match(/rf-folio">Two-column layout/g)?.length).toBe(twoColumn);
  });
});
