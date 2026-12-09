import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../core';
import { buildExpectedTextModel, CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT } from './expectedTextModel';

describe('expectedTextModel (RF-118)', () => {
  it('includes canonical visible contact, headings, entries, and bullets while excluding hidden and empty sections', () => {
    const base = createEmptyResumeDocument('Expected Text Resume');
    const resume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
      summary: 'Systems engineer focused on deterministic compilers.',
      experience: [
        {
          id: createId(),
          role: 'Staff Engineer',
          company: 'Analytical Engine Labs',
          location: 'London',
          start: { year: 2022, month: 1 },
          current: true,
          bullets: [{ id: createId(), text: 'Reduced p99 latency by 40%.' }],
        },
      ],
      projects: [
        {
          id: createId(),
          title: 'Secret Hidden Project',
          links: [],
          technologies: [{ id: createId(), text: 'Rust' }],
          bullets: [{ id: createId(), text: 'Should not appear when projects is hidden.' }],
        },
      ],
      hiddenSections: ['projects' as const],
    };

    const model = buildExpectedTextModel(resume, 'generated');
    expect(model.caveat).toBeNull();
    expect(model.visibleSections).toContain('summary');
    expect(model.visibleSections).toContain('experience');
    expect(model.visibleSections).not.toContain('projects');
    expect(model.visibleSections).not.toContain('certifications');

    const texts = model.anchors.map((a) => a.rawText);
    expect(texts).toContain('Ada Lovelace');
    expect(texts).toContain('ada@example.com');
    expect(texts).toContain('Experience');
    expect(texts).toContain('Staff Engineer');
    expect(texts).toContain('Reduced p99 latency by 40%.');
    expect(texts).not.toContain('Secret Hidden Project');
    expect(texts).not.toContain('Should not appear when projects is hidden.');
  });

  it('attaches an explicit expected-content caveat when sourceMode is custom', () => {
    const base = createEmptyResumeDocument('Custom Source Caveat Resume');
    const model = buildExpectedTextModel(base, 'custom');

    expect(model.sourceMode).toBe('custom');
    expect(model.caveat).toBe(CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT);
  });
});
