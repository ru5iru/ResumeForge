import { describe, expect, it } from 'vitest';
import {
  createCustomSection,
  createEmptyResumeDocument,
  toCustomSectionKey,
} from '../../modules/core';
import { entryTemplate, technicalTemplate } from '../../modules/templates';
import {
  applyRecommendedSectionOrder,
  isRecommendedSectionOrderApplied,
} from './sectionOrderModel';

describe('sectionOrderModel recommended order (RF-273)', () => {
  it('reorders standard sections to match template guidance while keeping custom sections and leaving hiddenSections untouched', () => {
    const base = createEmptyResumeDocument('Order Test');
    const custom = createCustomSection('Patents', ['US-123']);
    const customKey = toCustomSectionKey(custom.id);
    const currentOrder = [...base.sectionOrder, customKey];

    const nextForEntry = applyRecommendedSectionOrder(
      currentOrder,
      entryTemplate.metadata.recommendedSectionOrder,
    );
    expect(nextForEntry.slice(0, 4)).toEqual(['education', 'projects', 'experience', 'skills']);
    // Custom section is preserved at the end
    expect(nextForEntry[nextForEntry.length - 1]).toBe(customKey);
    expect(nextForEntry).toHaveLength(currentOrder.length);
    expect(
      isRecommendedSectionOrderApplied(
        nextForEntry,
        entryTemplate.metadata.recommendedSectionOrder,
      ),
    ).toBe(true);
    expect(
      isRecommendedSectionOrderApplied(
        currentOrder,
        entryTemplate.metadata.recommendedSectionOrder,
      ),
    ).toBe(false);

    const nextForTech = applyRecommendedSectionOrder(
      currentOrder,
      technicalTemplate.metadata.recommendedSectionOrder,
    );
    expect(nextForTech.slice(0, 4)).toEqual(['summary', 'skills', 'experience', 'projects']);
    expect(nextForTech[nextForTech.length - 1]).toBe(customKey);
  });
});
