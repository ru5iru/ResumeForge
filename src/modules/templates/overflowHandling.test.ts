import { describe, expect, it } from 'vitest';
import { createEmptyExperienceEntry, createId } from '../core';
import type { ResumeDocument } from '../core';
import { BUILTIN_TEMPLATES } from './defaultRegistry';
import {
  extractCompiledPageCount,
  findForbiddenClipOrShrinkMacros,
  parseCompilerOverflowWarnings,
} from './overflowHandling';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

function createLongThreePageResumeFixture(): ResumeDocument {
  const base = createSyntheticFullResumeFixture();
  const roles = Array.from({ length: 12 }, (_, idx) => {
    const n = idx + 1;
    return {
      ...createEmptyExperienceEntry(),
      company: `Synthetic Systems Corp ${n}`,
      role: `Staff Platform Engineer ${n}`,
      location: 'Seattle, WA',
      start: { year: 2012 + Math.floor(idx / 2), month: 1 },
      end: { year: 2013 + Math.floor(idx / 2), month: 12 },
      current: false,
      bullets: [
        {
          id: createId(),
          text: `Role ${n} long bullet: Designed and operated deterministic browser-first compilation pipelines with strict memory bounds, reproducible TeX asset manifests, and full Unicode text extraction verification across four single-column ATS templates without any silent truncation or shrinking.`,
        },
        {
          id: createId(),
          text: `Role ${n} secondary bullet: Coordinated cross-team architecture reviews, accessibility audits, and local IndexedDB backup recovery workflows for enterprise reliability.`,
        },
      ],
    };
  });

  return {
    ...base,
    experience: roles,
  };
}

describe('overflowHandling (RF-096)', () => {
  it('parses Overfull hbox/vbox and 3-page compiler log warnings cleanly', () => {
    const sampleLog = [
      'This is pdfTeX, Version 3.141592653-2.6-1.40.26 (TeX Live 2026)',
      'Overfull \\hbox (14.25pt too wide) in paragraph at lines 42--45',
      'Overfull \\vbox (6.5pt too high) has occurred while \\output is active',
      'Output written on main.pdf (3 pages, 48210 bytes).',
    ].join('\n');

    expect(extractCompiledPageCount(sampleLog)).toBe(3);

    const warnings = parseCompilerOverflowWarnings(sampleLog);
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toMatchObject({
      kind: 'overfull_hbox',
      severity: 'warning',
      overflowPt: 14.25,
      lineHint: '42--45',
    });
    expect(warnings[1]).toMatchObject({
      kind: 'overfull_vbox',
      severity: 'warning',
      overflowPt: 6.5,
    });
    expect(warnings[2]).toMatchObject({
      kind: 'multi_page',
      severity: 'info',
      pageCount: 3,
    });
  });

  it('preserves all long bullets and 3-page resume entries across all registered templates without silent clipping or shrinking', () => {
    const longDoc = createLongThreePageResumeFixture();

    for (const template of BUILTIN_TEMPLATES) {
      const rendered = template.render(longDoc);
      expect(
        findForbiddenClipOrShrinkMacros(
          rendered.source,
          template.metadata.supportsPhoto ? ['\\begin{minipage}'] : [],
        ),
      ).toEqual([]);

      // First and last roles and their full long bullets are retained verbatim
      expect(rendered.source).toContain('Synthetic Systems Corp 1');
      expect(rendered.source).toContain('Synthetic Systems Corp 12');
      expect(rendered.source).toContain('Role 1 long bullet:');
      expect(rendered.source).toContain('Role 12 long bullet:');
      expect(rendered.source).toContain('without any silent truncation or shrinking.');
    }
  });
});
