import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../../modules/core';
import { buildFirstResumeChecklistProgress } from './firstResumeChecklistModel';

describe('buildFirstResumeChecklistProgress (RF-227)', () => {
  it('reports 0 of 5 complete on a fresh blank resume with Contact as the next step', () => {
    const doc = createEmptyResumeDocument('My First Resume');
    const progress = buildFirstResumeChecklistProgress({
      document: doc,
      hasCompiledPreview: false,
      hasExported: false,
    });

    expect(progress.completedCount).toBe(0);
    expect(progress.totalCount).toBe(5);
    expect(progress.isComplete).toBe(false);
    expect(progress.nextStep?.id).toBe('contact');
  });

  it('advances step-by-step as contact, experience, education, preview, and export complete', () => {
    const base = createEmptyResumeDocument('Progress Test');

    const withContact = {
      ...base,
      contact: { ...base.contact, fullName: 'Ada Lovelace' },
    };
    expect(
      buildFirstResumeChecklistProgress({
        document: withContact,
        hasCompiledPreview: false,
        hasExported: false,
      }).nextStep?.id,
    ).toBe('experience');

    const withExperience = {
      ...withContact,
      experience: [
        {
          id: createId(),
          role: 'Engineer',
          company: 'Analytical Engine Co',
          current: true,
          bullets: [],
        },
      ],
    };
    expect(
      buildFirstResumeChecklistProgress({
        document: withExperience,
        hasCompiledPreview: false,
        hasExported: false,
      }).nextStep?.id,
    ).toBe('education');

    const withEducation = {
      ...withExperience,
      education: [
        {
          id: createId(),
          institution: 'University of London',
          qualification: 'BSc',
          field: 'Mathematics',
        },
      ],
    };
    const readyToPreview = buildFirstResumeChecklistProgress({
      document: withEducation,
      hasCompiledPreview: false,
      hasExported: false,
    });
    expect(readyToPreview.completedCount).toBe(3);
    expect(readyToPreview.nextStep?.id).toBe('preview');

    const readyToExport = buildFirstResumeChecklistProgress({
      document: withEducation,
      hasCompiledPreview: true,
      hasExported: false,
    });
    expect(readyToExport.completedCount).toBe(4);
    expect(readyToExport.nextStep?.id).toBe('export');

    const allDone = buildFirstResumeChecklistProgress({
      document: withEducation,
      hasCompiledPreview: true,
      hasExported: true,
    });
    expect(allDone.completedCount).toBe(5);
    expect(allDone.isComplete).toBe(true);
    expect(allDone.nextStep).toBeNull();
  });
});
