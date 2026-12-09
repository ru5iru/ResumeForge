import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createEmptyExperienceEntry,
  createEmptyResumeDocument,
  createId,
} from '../../modules/core';
import { analyzeResumeSuggestions, LONG_BULLET_THRESHOLD } from './deterministicSuggestions';
import { SuggestionsPanel } from './SuggestionsPanel';

describe('Deterministic suggestions (RF-083)', () => {
  it('detects duplicate bullets, inconsistent date precision, and long bullets without mutating the document', () => {
    const longBulletText = 'Architected and maintained '.repeat(10).trim();
    expect(longBulletText.length).toBeGreaterThan(LONG_BULLET_THRESHOLD);

    const doc = {
      ...createEmptyResumeDocument('Suggestions Test'),
      experience: [
        {
          ...createEmptyExperienceEntry(),
          company: 'Northstar Systems',
          role: 'Staff Engineer',
          start: { year: 2022, month: 3 },
          current: true,
          bullets: [
            { id: createId(), text: 'Built offline WebAssembly PDF pipeline.' },
            { id: createId(), text: longBulletText },
          ],
        },
        {
          ...createEmptyExperienceEntry(),
          company: 'Cascade Labs',
          role: 'Senior Engineer',
          start: { year: 2019 },
          end: { year: 2022 },
          current: false,
          bullets: [{ id: createId(), text: '  built offline webassembly pdf pipeline.  ' }],
        },
      ],
    };

    const snapshotBefore = structuredClone(doc);
    const suggestions = analyzeResumeSuggestions(doc);

    // Strictly read-only: document is untouched
    expect(doc).toEqual(snapshotBefore);

    const kinds = suggestions.map((s) => s.kind);
    expect(kinds).toContain('duplicate_bullet');
    expect(kinds).toContain('inconsistent_date');
    expect(kinds).toContain('long_bullet');

    const html = renderToStaticMarkup(<SuggestionsPanel document={doc} />);
    expect(html).toContain('data-slot="deterministic-suggestions-panel"');
    expect(html).toContain('data-suggestion-kind="duplicate_bullet"');
    expect(html).toContain('data-suggestion-kind="inconsistent_date"');
    expect(html).toContain('data-suggestion-kind="long_bullet"');
    // Never renders auto-rewrite or metric-invention buttons
    expect(html).not.toContain('<button');
  });

  it('reports zero warnings for a clean consistent resume', () => {
    const cleanDoc = {
      ...createEmptyResumeDocument('Clean Resume'),
      experience: [
        {
          ...createEmptyExperienceEntry(),
          company: 'Northstar Systems',
          role: 'Engineer',
          start: { year: 2021, month: 1 },
          end: { year: 2024, month: 6 },
          current: false,
          bullets: [{ id: createId(), text: 'Implemented deterministic resume parser.' }],
        },
      ],
    };

    expect(analyzeResumeSuggestions(cleanDoc)).toEqual([]);
    const html = renderToStaticMarkup(<SuggestionsPanel document={cleanDoc} />);
    expect(html).toContain('No deterministic warnings found.');
  });
});
