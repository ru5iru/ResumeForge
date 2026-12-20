import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createEmptyExperienceEntry,
  createEmptyResumeDocument,
  createId,
} from '../../modules/core';
import {
  analyzeResumeSuggestions,
  isLatinScriptText,
  LONG_BULLET_THRESHOLD,
  MAX_RECOMMENDED_BULLETS_PER_ROLE,
} from './deterministicSuggestions';
import { SuggestionsPanel } from './SuggestionsPanel';

describe('Deterministic suggestions (RF-083, RF-283)', () => {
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
    expect(kinds).toContain('mixed_bullet_punctuation');
    expect(kinds).toContain('tense_mismatch');

    const html = renderToStaticMarkup(<SuggestionsPanel document={doc} />);
    expect(html).toContain('data-slot="deterministic-suggestions-panel"');
    expect(html).toContain('data-suggestion-kind="duplicate_bullet"');
    expect(html).toContain('data-suggestion-kind="inconsistent_date"');
    expect(html).toContain('data-suggestion-kind="long_bullet"');
    expect(html).toContain('Dismiss');
    // Every button is strictly Dismiss/Restore — never auto-rewrite or apply
    const buttonLabels = [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1] ?? '');
    expect(buttonLabels.length).toBeGreaterThan(0);
    expect(buttonLabels.every((label) => /^(Dismiss|Restore \d+ dismissed)$/.test(label))).toBe(
      true,
    );
  });

  it('detects mixed bullet endings, past/current tense mismatch, too many bullets, and very short bullets', () => {
    const manyBullets = Array.from({ length: MAX_RECOMMENDED_BULLETS_PER_ROLE + 1 }, (_, i) => ({
      id: createId(),
      text: `Delivered deterministic service module number ${i + 1} with zero downtime.`,
    }));

    const doc = {
      ...createEmptyResumeDocument('RF-283 Rules Test'),
      experience: [
        {
          ...createEmptyExperienceEntry(),
          company: 'PastCorp',
          role: 'Engineer',
          start: { year: 2018, month: 1 },
          end: { year: 2021, month: 6 },
          current: false,
          bullets: [
            { id: createId(), text: 'Lead backend architecture for billing services' },
            { id: createId(), text: 'Fixed bugs.' },
          ],
        },
        {
          ...createEmptyExperienceEntry(),
          company: 'CurrentCorp',
          role: 'Staff Engineer',
          start: { year: 2021, month: 7 },
          current: true,
          bullets: manyBullets,
        },
      ],
    };

    const suggestions = analyzeResumeSuggestions(doc);
    const kinds = new Set(suggestions.map((s) => s.kind));
    expect(kinds.has('mixed_bullet_punctuation')).toBe(true);
    expect(kinds.has('tense_mismatch')).toBe(true);
    expect(kinds.has('short_bullet')).toBe(true);
    expect(kinds.has('too_many_bullets')).toBe(true);
  });

  it('never runs writing heuristics on non-Latin text (Sinhala, Japanese, Cyrillic, Arabic)', () => {
    expect(isLatinScriptText('Delivered deterministic PDF pipeline.')).toBe(true);
    expect(isLatinScriptText('සිංහල පෙළ')).toBe(false);
    expect(isLatinScriptText('システム開発')).toBe(false);
    expect(isLatinScriptText('Разработка систем')).toBe(false);

    const nonLatinBullets = Array.from({ length: 10 }, (_, idx) => ({
      id: createId(),
      text: idx % 2 === 0 ? `සිංහල ${idx}.` : `システム ${idx}`,
    }));

    const doc = {
      ...createEmptyResumeDocument('Non-Latin Resume'),
      experience: [
        {
          ...createEmptyExperienceEntry(),
          company: 'GlobalOrg',
          role: 'Engineer',
          start: { year: 2020, month: 1 },
          end: { year: 2023, month: 1 },
          current: false,
          bullets: nonLatinBullets,
        },
      ],
    };

    const suggestions = analyzeResumeSuggestions(doc);
    const writingKinds = suggestions.filter(
      (s) =>
        s.kind === 'mixed_bullet_punctuation' ||
        s.kind === 'tense_mismatch' ||
        s.kind === 'too_many_bullets' ||
        s.kind === 'short_bullet' ||
        s.kind === 'long_bullet',
    );
    expect(writingKinds).toEqual([]);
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
    expect(html).toContain('No suggestions right now.');
  });
});
