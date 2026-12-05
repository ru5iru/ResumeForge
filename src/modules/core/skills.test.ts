import { describe, expect, it } from 'vitest';
import {
  createEmptySkillCategory,
  createId,
  normalizeSkillCategoryWhitespace,
  normalizeSkillsSectionWhitespace,
  reorderSkillCategories,
  reorderSkillItems,
  skillCategorySchema,
  skillsSectionSchema,
} from './index';

describe('core skill schemas, ordering, and on-request whitespace normalization', () => {
  it('preserves user whitespace verbatim during schema parsing and normalizes only on request', () => {
    const categoryId = createId();
    const itemAId = createId();
    const itemBId = createId();

    const parsed = skillCategorySchema.parse({
      id: categoryId,
      label: '  Programming   Languages  ',
      items: [
        { id: itemAId, text: '  TypeScript  ' },
        { id: itemBId, text: 'C++   /   WebAssembly' },
      ],
    });

    // Schema parsing must not silently trim or collapse whitespace
    expect(parsed.label).toBe('  Programming   Languages  ');
    expect(parsed.items[0]?.text).toBe('  TypeScript  ');
    expect(parsed.items[1]?.text).toBe('C++   /   WebAssembly');

    // Explicit normalization cleans whitespace while preserving exact IDs
    const normalized = normalizeSkillCategoryWhitespace(parsed);
    expect(normalized).toEqual({
      id: categoryId,
      label: 'Programming Languages',
      items: [
        { id: itemAId, text: 'TypeScript' },
        { id: itemBId, text: 'C++ / WebAssembly' },
      ],
    });

    // Input remains unmutated
    expect(parsed.label).toBe('  Programming   Languages  ');
    expect(normalizeSkillsSectionWhitespace([parsed])).toEqual([normalized]);
  });

  it('keeps category and item IDs stable across immutable reordering', () => {
    const catA = {
      id: createId(),
      label: 'Languages',
      items: [
        { id: createId(), text: 'TypeScript' },
        { id: createId(), text: 'Rust' },
        { id: createId(), text: 'SQL' },
      ],
    };
    const catB = {
      id: createId(),
      label: 'Tooling',
      items: [{ id: createId(), text: 'LaTeX' }],
    };

    const reorderedCats = reorderSkillCategories([catA, catB], 0, 1);
    expect(reorderedCats.map((c) => c.id)).toEqual([catB.id, catA.id]);

    const reorderedItems = reorderSkillItems(catA, 2, 0);
    expect(reorderedItems.id).toBe(catA.id);
    expect(reorderedItems.items.map((i) => i.id)).toEqual([
      catA.items[2]!.id,
      catA.items[0]!.id,
      catA.items[1]!.id,
    ]);
    // Original order untouched
    expect(catA.items[0]?.text).toBe('TypeScript');

    expect(() => reorderSkillCategories([catA], 0, 2)).toThrow(RangeError);
    expect(() => reorderSkillItems(catA, -1, 0)).toThrow(RangeError);
  });

  it('supports blank draft categories and rejects duplicate IDs, control characters, and extra keys', () => {
    const draft = createEmptySkillCategory();
    expect(skillCategorySchema.parse(draft)).toEqual(draft);

    const dupItemId = createId();
    expect(
      skillCategorySchema.safeParse({
        id: createId(),
        label: 'Languages',
        items: [
          { id: dupItemId, text: 'TypeScript' },
          { id: dupItemId, text: 'Python' },
        ],
      }).success,
    ).toBe(false);

    const dupCatId = createId();
    expect(
      skillsSectionSchema.safeParse([
        { id: dupCatId, label: 'A', items: [] },
        { id: dupCatId, label: 'B', items: [] },
      ]).success,
    ).toBe(false);

    expect(
      skillCategorySchema.safeParse({
        id: createId(),
        label: 'Bad\nLabel',
        items: [],
      }).success,
    ).toBe(false);

    expect(
      skillCategorySchema.safeParse({
        id: createId(),
        label: 'Languages',
        items: [],
        proficiency: 'expert',
      }).success,
    ).toBe(false);
  });
});
