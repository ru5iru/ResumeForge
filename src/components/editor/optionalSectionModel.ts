import {
  achievementsSectionSchema,
  createCustomSection,
  createId,
  customSectionsListSchema,
  languagesSectionSchema,
  publicationsSectionSchema,
  STANDARD_SECTION_KEYS,
  toCustomSectionKey,
} from '../../modules/core';
import type { BulletItem, CustomSection, SectionKey } from '../../modules/core';

export const MAX_OPTIONAL_ITEMS = 40;
export const MAX_CUSTOM_SECTIONS = 20;
export const MAX_CUSTOM_SECTION_ENTRIES = 50;

export type OptionalListSectionKind = 'achievements' | 'languages' | 'publications';

export function addOptionalItem(
  items: readonly BulletItem[],
  text = '',
  maxItems = MAX_OPTIONAL_ITEMS,
): BulletItem[] {
  if (items.length >= maxItems) {
    return [...items];
  }
  return [...items, { id: createId(), text }];
}

export function updateOptionalItemText(
  items: readonly BulletItem[],
  id: string,
  text: string,
): BulletItem[] {
  return items.map((item) => (item.id === id ? { ...item, text } : item));
}

export function removeOptionalItemById(items: readonly BulletItem[], id: string): BulletItem[] {
  return items.filter((item) => item.id !== id);
}

export type OptionalListValidationResult =
  | { readonly ok: true; readonly items: BulletItem[] }
  | { readonly ok: false; readonly error: string };

export function validateOptionalItemList(
  kind: OptionalListSectionKind,
  items: readonly BulletItem[],
): OptionalListValidationResult {
  const schema =
    kind === 'achievements'
      ? achievementsSectionSchema
      : kind === 'languages'
        ? languagesSectionSchema
        : publicationsSectionSchema;

  const candidate = items.map((item) => ({
    id: item.id,
    text: item.text.trim(),
  }));

  const parsed = schema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, items: parsed.data };
  }

  return {
    ok: false,
    error: parsed.error.issues[0]?.message ?? 'Optional section contains invalid entries.',
  };
}

export function syncSectionKeysWithCustomSections(
  customSections: readonly CustomSection[],
  sectionOrder: readonly SectionKey[],
  hiddenSections: readonly SectionKey[],
): { readonly sectionOrder: SectionKey[]; readonly hiddenSections: SectionKey[] } {
  const validKeys = new Set<SectionKey>([
    ...STANDARD_SECTION_KEYS,
    ...customSections.map((section) => toCustomSectionKey(section.id)),
  ]);

  const nextOrder: SectionKey[] = [];
  const seen = new Set<SectionKey>();
  for (const key of sectionOrder) {
    if (validKeys.has(key) && !seen.has(key)) {
      nextOrder.push(key);
      seen.add(key);
    }
  }
  for (const key of validKeys) {
    if (!seen.has(key)) {
      nextOrder.push(key);
      seen.add(key);
    }
  }

  const nextHidden = hiddenSections.filter((key) => validKeys.has(key));
  return { sectionOrder: nextOrder, hiddenSections: nextHidden };
}

export function addCustomSectionToList(
  customSections: readonly CustomSection[],
  sectionOrder: readonly SectionKey[],
  hiddenSections: readonly SectionKey[],
  heading = 'Additional Information',
): {
  readonly customSections: CustomSection[];
  readonly sectionOrder: SectionKey[];
  readonly hiddenSections: SectionKey[];
  readonly createdSection: CustomSection | null;
} {
  if (customSections.length >= MAX_CUSTOM_SECTIONS) {
    return {
      customSections: [...customSections],
      sectionOrder: [...sectionOrder],
      hiddenSections: [...hiddenSections],
      createdSection: null,
    };
  }

  const created = createCustomSection(heading);
  const nextCustomSections = [...customSections, created];
  const synced = syncSectionKeysWithCustomSections(
    nextCustomSections,
    sectionOrder,
    hiddenSections,
  );

  return {
    customSections: nextCustomSections,
    sectionOrder: synced.sectionOrder,
    hiddenSections: synced.hiddenSections,
    createdSection: created,
  };
}

export function removeCustomSectionFromList(
  customSections: readonly CustomSection[],
  sectionOrder: readonly SectionKey[],
  hiddenSections: readonly SectionKey[],
  customSectionId: string,
): {
  readonly customSections: CustomSection[];
  readonly sectionOrder: SectionKey[];
  readonly hiddenSections: SectionKey[];
} {
  const nextCustomSections = customSections.filter((section) => section.id !== customSectionId);
  const synced = syncSectionKeysWithCustomSections(
    nextCustomSections,
    sectionOrder,
    hiddenSections,
  );
  return {
    customSections: nextCustomSections,
    sectionOrder: synced.sectionOrder,
    hiddenSections: synced.hiddenSections,
  };
}

export type CustomSectionsValidationResult =
  | { readonly ok: true; readonly customSections: CustomSection[] }
  | { readonly ok: false; readonly error: string };

export function validateCustomSectionsList(
  customSections: readonly CustomSection[],
): CustomSectionsValidationResult {
  const candidate = customSections.map((section) => ({
    id: section.id,
    heading: section.heading.trim(),
    entries: section.entries.map((entry) => ({
      id: entry.id,
      text: entry.text.trim(),
    })),
  }));

  const parsed = customSectionsListSchema.safeParse(candidate);
  if (parsed.success) {
    return { ok: true, customSections: parsed.data };
  }

  return {
    ok: false,
    error: parsed.error.issues[0]?.message ?? 'Custom section contains invalid values.',
  };
}

/** Puts a removed custom section back with its old position and visibility. */
export function restoreCustomSectionToList(
  customSections: readonly CustomSection[],
  sectionOrder: readonly SectionKey[],
  hiddenSections: readonly SectionKey[],
  removed: {
    readonly section: CustomSection;
    readonly index: number;
    readonly orderIndex: number;
    readonly wasHidden: boolean;
  },
): {
  readonly customSections: CustomSection[];
  readonly sectionOrder: SectionKey[];
  readonly hiddenSections: SectionKey[];
} {
  if (customSections.some((section) => section.id === removed.section.id)) {
    return {
      customSections: [...customSections],
      sectionOrder: [...sectionOrder],
      hiddenSections: [...hiddenSections],
    };
  }
  const nextCustomSections = [...customSections];
  nextCustomSections.splice(
    Math.min(Math.max(removed.index, 0), nextCustomSections.length),
    0,
    removed.section,
  );
  const key = toCustomSectionKey(removed.section.id);
  const synced = syncSectionKeysWithCustomSections(
    nextCustomSections,
    sectionOrder,
    hiddenSections,
  );
  const withoutKey = synced.sectionOrder.filter((item) => item !== key);
  withoutKey.splice(Math.min(Math.max(removed.orderIndex, 0), withoutKey.length), 0, key);
  const hidden = removed.wasHidden
    ? [...new Set<SectionKey>([...synced.hiddenSections, key])]
    : synced.hiddenSections;
  return { customSections: nextCustomSections, sectionOrder: withoutKey, hiddenSections: hidden };
}
