import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptySkillCategory, createId } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { SkillsEditor } from './SkillsEditor';
import {
  addSkillCategory,
  addSkillItem,
  moveSkillCategory,
  moveSkillItem,
  updateSkillCategoryLabel,
  validateSkillsSection,
} from './skillsEditorModel';

describe('SkillsEditor (RF-074)', () => {
  it('retains technical punctuation verbatim and supports category and skill reordering across IndexedDB saves', async () => {
    const created = await resumeRepository.create({ title: 'Skills Punctuation Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let categories = addSkillCategory([]);
    categories = addSkillCategory(categories);
    const [catA, catB] = categories;
    expect(catA && catB).toBeTruthy();

    categories = updateSkillCategoryLabel(categories, catA!.id, 'Languages & Runtimes');
    categories = updateSkillCategoryLabel(categories, catB!.id, 'DevOps & Networking');

    categories = addSkillItem(categories, catA!.id, 'C++');
    categories = addSkillItem(categories, catA!.id, 'C#');
    categories = addSkillItem(categories, catA!.id, '.NET');
    categories = addSkillItem(categories, catA!.id, 'Node.js');
    categories = addSkillItem(categories, catB!.id, 'CI/CD');
    categories = addSkillItem(categories, catB!.id, 'TCP/IP');

    // Reorder skill item: move '.NET' (index 2) to index 0
    categories = moveSkillItem(categories, catA!.id, 2, 0);
    // Reorder categories: move catB (index 1) to index 0
    categories = moveSkillCategory(categories, 1, 0);

    const validated = validateSkillsSection(categories);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      skills: validated.skills,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.skills.map((c) => c.label)).toEqual([
      'DevOps & Networking',
      'Languages & Runtimes',
    ]);
    expect(reloaded.value.skills[0]?.items.map((i) => i.text)).toEqual(['CI/CD', 'TCP/IP']);
    expect(reloaded.value.skills[1]?.items.map((i) => i.text)).toEqual([
      '.NET',
      'C++',
      'C#',
      'Node.js',
    ]);
  });

  it('rejects control characters in skill labels or items', () => {
    const bad = validateSkillsSection([
      {
        ...createEmptySkillCategory(),
        label: 'Systems',
        items: [{ id: createId(), text: 'C++\u0000bad' }],
      },
    ]);
    expect(bad.ok).toBe(false);
  });

  it('renders accessible category and skill reorder controls with punctuation retained', () => {
    const category = {
      ...createEmptySkillCategory(),
      label: 'Languages',
      items: [
        { id: createId(), text: 'C++' },
        { id: createId(), text: 'C#' },
        { id: createId(), text: '.NET' },
      ],
    };

    const html = renderToStaticMarkup(
      <SkillsEditor initialCategories={[category]} saving={false} onSaveSkills={() => {}} />,
    );

    expect(html).toContain('data-slot="skill-category-card"');
    expect(html).toContain(`data-category-id="${category.id}"`);
    expect(html).toContain('value="C++"');
    expect(html).toContain('value="C#"');
    expect(html).toContain('value=".NET"');
    expect(html).toContain('Move up: category 1');
    expect(html).toContain('Move down: category 1');
    expect(html).toContain('Move up: skill 1');
    expect(html).toContain('Move down: skill 3');
    expect(html).toContain('Add category');
    expect(html).toContain('Add skill');
  });
});
