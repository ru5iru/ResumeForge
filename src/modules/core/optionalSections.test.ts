import { describe, expect, it } from 'vitest';
import {
  achievementsSectionSchema,
  createCustomSection,
  createId,
  customSectionSchema,
  customSectionsListSchema,
  getRenderableOptionalSections,
  isSectionEmpty,
  languagesSectionSchema,
  publicationsSectionSchema,
  toCustomSectionKey,
} from './index';

describe('core optional and custom sections schemas', () => {
  it('validates achievements, languages, publications, and preserves unknown custom section content', () => {
    const achievements = achievementsSectionSchema.parse([
      { id: createId(), text: '1st Place — National Systems Olympiad (2023)' },
    ]);
    const languages = languagesSectionSchema.parse([
      { id: createId(), text: 'English (Native)' },
      { id: createId(), text: 'Deutsch (B2)' },
    ]);
    const publications = publicationsSectionSchema.parse([
      { id: createId(), text: 'Deterministic PDF Verification in Browsers (2025)' },
    ]);

    const volunteering = createCustomSection('Volunteering & Open Source', [
      'Maintainer of local-first LaTeX tooling since 2022.',
      'Mentored 12 university students on accessibility.',
    ]);
    const parsedCustom = customSectionsListSchema.parse([volunteering]);

    expect(achievements).toHaveLength(1);
    expect(languages).toHaveLength(2);
    expect(publications).toHaveLength(1);
    expect(parsedCustom[0]?.heading).toBe('Volunteering & Open Source');
    expect(parsedCustom[0]?.entries).toHaveLength(2);
    expect(toCustomSectionKey(volunteering.id)).toBe(`custom:${volunteering.id}`);
  });

  it('omits empty or whitespace-only optional and custom sections from renderable output without mutating drafts', () => {
    const emptyCustom = createCustomSection('Patents', ['   ', '']);
    const untitledCustom = createCustomSection('   ', ['Orphan entry']);
    const populatedCustom = createCustomSection('Speaking', [
      'Keynote — Local-First Conf Zürich',
      '   ',
    ]);

    const input = {
      achievements: [{ id: createId(), text: '   ' }],
      languages: [{ id: createId(), text: 'English (Fluent)' }],
      publications: [],
      customSections: [emptyCustom, untitledCustom, populatedCustom],
    };

    expect(isSectionEmpty(input.achievements)).toBe(true);
    expect(isSectionEmpty(input.languages)).toBe(false);

    const output = getRenderableOptionalSections(input);
    expect(output.achievements).toBeUndefined();
    expect(output.publications).toBeUndefined();
    expect(output.languages).toEqual(input.languages);
    expect(output.customSections).toHaveLength(1);
    expect(output.customSections[0]?.heading).toBe('Speaking');
    expect(output.customSections[0]?.entries).toHaveLength(1);

    // Original draft remains intact (unknown/blank draft entries not mutated)
    expect(populatedCustom.entries).toHaveLength(2);
    expect(emptyCustom.entries).toHaveLength(2);
  });

  it('rejects duplicate IDs, control characters, and extra keys across optional and custom sections', () => {
    const dupId = createId();
    expect(
      achievementsSectionSchema.safeParse([
        { id: dupId, text: 'A' },
        { id: dupId, text: 'B' },
      ]).success,
    ).toBe(false);

    expect(
      customSectionSchema.safeParse({
        id: createId(),
        heading: 'Custom',
        entries: [
          { id: dupId, text: 'One' },
          { id: dupId, text: 'Two' },
        ],
      }).success,
    ).toBe(false);

    expect(
      customSectionsListSchema.safeParse([
        { id: dupId, heading: 'Sec A', entries: [] },
        { id: dupId, heading: 'Sec B', entries: [] },
      ]).success,
    ).toBe(false);

    expect(
      customSectionSchema.safeParse({
        id: createId(),
        heading: 'Bad\nHeading',
        entries: [],
      }).success,
    ).toBe(false);

    expect(
      customSectionSchema.safeParse({
        id: createId(),
        heading: 'Custom',
        entries: [],
        icon: 'star',
      }).success,
    ).toBe(false);
  });
});
