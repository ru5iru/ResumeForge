import {
  createEmptySkillCategory,
  createId,
  reorderSkillCategories,
  reorderSkillItems,
  skillsSectionSchema,
} from '../../modules/core';
import type { SkillCategory } from '../../modules/core';

export const MAX_SKILL_CATEGORIES = 20;
export const MAX_SKILLS_PER_CATEGORY = 60;

export function addSkillCategory(categories: readonly SkillCategory[]): SkillCategory[] {
  if (categories.length >= MAX_SKILL_CATEGORIES) {
    return [...categories];
  }
  return [...categories, createEmptySkillCategory()];
}

export function removeSkillCategoryById(
  categories: readonly SkillCategory[],
  categoryId: string,
): SkillCategory[] {
  return categories.filter((category) => category.id !== categoryId);
}

export function updateSkillCategoryLabel(
  categories: readonly SkillCategory[],
  categoryId: string,
  label: string,
): SkillCategory[] {
  return categories.map((category) =>
    category.id === categoryId ? { ...category, label } : category,
  );
}

export function moveSkillCategory(
  categories: readonly SkillCategory[],
  fromIndex: number,
  toIndex: number,
): SkillCategory[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= categories.length ||
    toIndex >= categories.length ||
    fromIndex === toIndex
  ) {
    return [...categories];
  }
  return reorderSkillCategories(categories, fromIndex, toIndex);
}

export function addSkillItem(
  categories: readonly SkillCategory[],
  categoryId: string,
  text = '',
): SkillCategory[] {
  return categories.map((category) => {
    if (category.id !== categoryId || category.items.length >= MAX_SKILLS_PER_CATEGORY) {
      return category;
    }
    return {
      ...category,
      items: [...category.items, { id: createId(), text }],
    };
  });
}

export function updateSkillItemText(
  categories: readonly SkillCategory[],
  categoryId: string,
  itemId: string,
  text: string,
): SkillCategory[] {
  return categories.map((category) => {
    if (category.id !== categoryId) {
      return category;
    }
    return {
      ...category,
      items: category.items.map((item) => (item.id === itemId ? { ...item, text } : item)),
    };
  });
}

export function removeSkillItemById(
  categories: readonly SkillCategory[],
  categoryId: string,
  itemId: string,
): SkillCategory[] {
  return categories.map((category) => {
    if (category.id !== categoryId) {
      return category;
    }
    return {
      ...category,
      items: category.items.filter((item) => item.id !== itemId),
    };
  });
}

export function moveSkillItem(
  categories: readonly SkillCategory[],
  categoryId: string,
  fromIndex: number,
  toIndex: number,
): SkillCategory[] {
  return categories.map((category) => {
    if (
      category.id !== categoryId ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= category.items.length ||
      toIndex >= category.items.length ||
      fromIndex === toIndex
    ) {
      return category;
    }
    return reorderSkillItems(category, fromIndex, toIndex);
  });
}

export type SkillsValidationResult =
  | { readonly ok: true; readonly skills: SkillCategory[] }
  | { readonly ok: false; readonly error: string };

export function validateSkillsSection(
  categories: readonly SkillCategory[],
): SkillsValidationResult {
  const candidate = categories.map((category) => ({
    id: category.id,
    label: category.label.trim(),
    items: category.items.map((item) => ({
      id: item.id,
      text: item.text.trim(),
    })),
  }));

  const parsed = skillsSectionSchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, skills: parsed.data };
  }

  return {
    ok: false,
    error: parsed.error.issues[0]?.message ?? 'Skills section contains invalid values.',
  };
}
