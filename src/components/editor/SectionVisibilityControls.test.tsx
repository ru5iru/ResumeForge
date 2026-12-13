import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyProjectEntry, createEmptyResumeDocument } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { SectionVisibilityControls } from './SectionVisibilityControls';
import {
  getVisibleOrderedSections,
  isSectionHidden,
  toggleSectionVisibility,
} from './sectionVisibilityModel';

describe('SectionVisibilityControls (RF-078)', () => {
  it('hides sections from generated output while preserving all stored data in IndexedDB', async () => {
    const created = await resumeRepository.create({ title: 'Visibility Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const project = {
      ...createEmptyProjectEntry(),
      title: 'Offline LaTeX Engine',
    };

    const withProject = await resumeRepository.update(created.value.id, created.value.revision, {
      projects: [project],
    });
    expect(withProject.ok).toBe(true);
    if (!withProject.ok) return;

    // Hide projects section
    const nextHidden = toggleSectionVisibility(withProject.value.hiddenSections, 'projects');
    expect(isSectionHidden(nextHidden, 'projects')).toBe(true);

    const hiddenSaved = await resumeRepository.update(
      withProject.value.id,
      withProject.value.revision,
      { hiddenSections: nextHidden },
    );
    expect(hiddenSaved.ok).toBe(true);
    if (!hiddenSaved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    // Hidden section is omitted from visible output
    expect(getVisibleOrderedSections(reloaded.value)).not.toContain('projects');
    // Underlying data is 100% preserved
    expect(reloaded.value.projects).toEqual([project]);

    // Toggling back restores visibility
    const restoredHidden = toggleSectionVisibility(reloaded.value.hiddenSections, 'projects');
    expect(isSectionHidden(restoredHidden, 'projects')).toBe(false);
    expect(
      getVisibleOrderedSections({ ...reloaded.value, hiddenSections: restoredHidden }),
    ).toContain('projects');
  });

  it('renders Show/Hide buttons whose accessible names start with their visible text', () => {
    const doc = {
      ...createEmptyResumeDocument('Visibility Render'),
      hiddenSections: ['publications' as const],
    };

    const html = renderToStaticMarkup(
      <SectionVisibilityControls document={doc} saving={false} onToggleVisibility={() => {}} />,
    );

    expect(html).toContain('data-slot="section-visibility-controls"');
    expect(html).toContain('data-section-key="publications" data-visibility="hidden"');
    expect(html).toContain('aria-label="Show Publications section"');
    expect(html).toContain('>Show</button>');
    expect(html).toContain('(hidden)');
    expect(html).not.toContain('aria-pressed');
    expect(html).toContain('data-section-key="experience" data-visibility="visible"');
    expect(html).toContain('aria-label="Hide Experience section"');
    expect(html).toContain('>Hide</button>');
  });
});
