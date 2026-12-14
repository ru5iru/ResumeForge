import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { SectionOrderControls } from './SectionOrderControls';
import { buildOrderedSourceOutline, reorderSections } from './sectionOrderModel';

describe('SectionOrderControls (RF-079)', () => {
  it('persists reordered sections in IndexedDB and applies the order to generated source outline', async () => {
    const created = await resumeRepository.create({ title: 'Section Order Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Move 'skills' (index 3) to index 0 (ahead of summary/experience/education)
    const skillsIndex = created.value.sectionOrder.indexOf('skills');
    expect(skillsIndex).toBeGreaterThan(0);

    const nextOrder = reorderSections(created.value.sectionOrder, skillsIndex, 0);
    expect(nextOrder[0]).toBe('skills');
    expect(nextOrder).toHaveLength(created.value.sectionOrder.length);

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      sectionOrder: nextOrder,
      hiddenSections: ['publications'],
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.sectionOrder[0]).toBe('skills');

    const outline = buildOrderedSourceOutline(reloaded.value);
    expect(outline[0]).toEqual({ key: 'skills', heading: 'Skills' });
    expect(outline.some((item) => item.key === 'publications')).toBe(false);
  });

  it('renders keyboard Move up / Move down buttons and optional draggable rows', () => {
    const doc = createEmptyResumeDocument('Order Render Test');

    const html = renderToStaticMarkup(
      <SectionOrderControls document={doc} saving={false} onReorderSections={() => {}} />,
    );

    expect(html).toContain('data-slot="section-order-controls"');
    expect(html).toContain('draggable="true"');
    expect(html).toContain('data-section-key="summary" data-order-index="0"');
    expect(html).toContain('aria-label="Move up: Summary"');
    expect(html).toContain('aria-label="Move down: Summary"');
    expect(html).toContain('aria-label="Move up: Experience"');
  });
});
