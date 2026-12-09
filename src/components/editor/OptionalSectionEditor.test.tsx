import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createCustomSection, createId, toCustomSectionKey } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { CustomSectionEditor, OptionalSectionEditor } from './OptionalSectionEditor';
import {
  addCustomSectionToList,
  addOptionalItem,
  removeCustomSectionFromList,
  validateCustomSectionsList,
  validateOptionalItemList,
} from './optionalSectionModel';

describe('OptionalSectionEditor & CustomSectionEditor (RF-077)', () => {
  it('saves achievements, languages, publications, and custom sections without discarding unrecognized data', async () => {
    const created = await resumeRepository.create({ title: 'Optional Sections Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const achievements = addOptionalItem([], 'Published open-source WebAssembly TeX benchmark.');
    const languages = addOptionalItem([], 'English (Native) · Japanese (JLPT N2)');
    const publications = addOptionalItem([], 'Deterministic Parsing Without AI, 2026.');

    const achVal = validateOptionalItemList('achievements', achievements);
    const langVal = validateOptionalItemList('languages', languages);
    const pubVal = validateOptionalItemList('publications', publications);
    expect(achVal.ok && langVal.ok && pubVal.ok).toBe(true);
    if (!achVal.ok || !langVal.ok || !pubVal.ok) return;

    const addedCustom = addCustomSectionToList(
      created.value.customSections,
      created.value.sectionOrder,
      created.value.hiddenSections,
      'Unclassified Imported Notes',
    );
    expect(addedCustom.createdSection).not.toBeNull();
    const customId = addedCustom.createdSection!.id;
    const customKey = toCustomSectionKey(customId);
    expect(addedCustom.sectionOrder).toContain(customKey);

    const populatedCustom = addedCustom.customSections.map((section) =>
      section.id === customId
        ? {
            ...section,
            entries: [
              { id: createId(), text: 'Security clearance: Public Trust (unrecognized line 1)' },
              { id: createId(), text: 'Amateur radio license: K7SYN (unrecognized line 2)' },
            ],
          }
        : section,
    );
    const customVal = validateCustomSectionsList(populatedCustom);
    expect(customVal.ok).toBe(true);
    if (!customVal.ok) return;

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      achievements: achVal.items,
      languages: langVal.items,
      publications: pubVal.items,
      customSections: customVal.customSections,
      sectionOrder: addedCustom.sectionOrder,
      hiddenSections: addedCustom.hiddenSections,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.achievements).toEqual(achVal.items);
    expect(reloaded.value.languages).toEqual(langVal.items);
    expect(reloaded.value.publications).toEqual(pubVal.items);
    expect(reloaded.value.customSections[0]?.entries.map((e) => e.text)).toEqual([
      'Security clearance: Public Trust (unrecognized line 1)',
      'Amateur radio license: K7SYN (unrecognized line 2)',
    ]);

    // Removing custom section keeps sectionOrder & hiddenSections in sync
    const removed = removeCustomSectionFromList(
      reloaded.value.customSections,
      reloaded.value.sectionOrder,
      reloaded.value.hiddenSections,
      customId,
    );
    expect(removed.customSections).toHaveLength(0);
    expect(removed.sectionOrder).not.toContain(customKey);
  });

  it('renders optional list and custom section editors preserving all unrecognized entries verbatim', () => {
    const achHtml = renderToStaticMarkup(
      <OptionalSectionEditor
        kind="achievements"
        initialItems={[{ id: createId(), text: 'Award 2025 — Best Local-First App' }]}
        saving={false}
        onSaveItems={() => {}}
        onAddCustomSection={() => {}}
      />,
    );
    expect(achHtml).toContain('data-section-kind="achievements"');
    expect(achHtml).toContain('Award 2025 — Best Local-First App');
    expect(achHtml).toContain('Add custom section');

    const customSection = createCustomSection('Additional Information', [
      'Preserved raw line with symbols: #1 / 100%',
    ]);
    const customHtml = renderToStaticMarkup(
      <CustomSectionEditor
        section={customSection}
        allCustomSections={[customSection]}
        saving={false}
        onSaveCustomSections={() => {}}
        onRemoveCustomSection={() => {}}
      />,
    );
    expect(customHtml).toContain('data-slot="custom-section-editor"');
    expect(customHtml).toContain('Additional Information');
    expect(customHtml).toContain('Preserved raw line with symbols: #1 / 100%');
  });
});
