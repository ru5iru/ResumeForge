import { describe, expect, it } from 'vitest';
import { createDefaultLayoutSettings } from '../core';
import type { LayoutSettings } from '../core';
import { BUILTIN_TEMPLATES } from './defaultRegistry';
import { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

describe('layoutPreamble & bounded layout preferences (RF-095)', () => {
  it('applies A4 and Letter page sizes, approved fonts, and bounded spacing across all four templates', () => {
    const fixture = createSyntheticFullResumeFixture();

    for (const template of BUILTIN_TEMPLATES) {
      const a4Doc = {
        ...fixture,
        layout: {
          ...fixture.layout,
          templateId: template.metadata.id,
          pageSize: 'A4' as const,
          fontId: 'lmodern' as const,
          fontSizePt: 11,
          marginMm: 18,
          spacing: 'normal' as const,
        },
      };
      const letterDoc = {
        ...fixture,
        layout: {
          ...fixture.layout,
          templateId: template.metadata.id,
          pageSize: 'Letter' as const,
          fontId: 'charter' as const,
          fontSizePt: 10,
          marginMm: 15,
          spacing: 'compact' as const,
        },
      };

      const a4Rendered = template.render(a4Doc);
      const letterRendered = template.render(letterDoc);

      expect(a4Rendered.source).toContain('\\documentclass[11pt,a4paper]{article}');
      expect(a4Rendered.source).toContain('\\usepackage[margin=18mm]{geometry}');
      expect(a4Rendered.source).toContain('\\linespread{1.05}');

      expect(letterRendered.source).toContain('\\documentclass[10pt,letterpaper]{article}');
      expect(letterRendered.source).toContain('\\renewcommand{\\rmdefault}{lmvtt}');
      expect(letterRendered.source).toContain('\\usepackage[margin=15mm]{geometry}');
      expect(letterRendered.source).toContain('\\linespread{0.95}');
    }

    expect(getBoundedEntrySpacing('compact')).toBe('\\smallskip');
    expect(getBoundedEntrySpacing('normal')).toBe('\\medskip');
    expect(getBoundedEntrySpacing('relaxed')).toBe('\\bigskip');
  });

  it('rejects unchecked raw LaTeX commands and out-of-bounds layout values', () => {
    const base = createDefaultLayoutSettings();

    expect(() =>
      buildBoundedLatexPreamble({
        ...base,
        pageSize: 'a4paper]{article}\\write18{id}' as LayoutSettings['pageSize'],
      }),
    ).toThrow();

    expect(() =>
      buildBoundedLatexPreamble({
        ...base,
        fontId: 'lmodern}\\input{/etc/passwd' as LayoutSettings['fontId'],
      }),
    ).toThrow();

    expect(() =>
      buildBoundedLatexPreamble({
        ...base,
        marginMm: 50,
      }),
    ).toThrow();

    expect(() =>
      buildBoundedLatexPreamble({
        ...base,
        fontSizePt: 7,
      }),
    ).toThrow();
  });

  it('produces distinct output for 10.5 pt vs 11 pt, every bundled font, and Classic vs Academic templates (RF-201)', () => {
    const base = createDefaultLayoutSettings();
    const p105 = buildBoundedLatexPreamble({ ...base, fontSizePt: 10.5 }).join('\n');
    const p110 = buildBoundedLatexPreamble({ ...base, fontSizePt: 11 }).join('\n');
    expect(p105).toContain('\\AtBeginDocument{\\fontsize{10.5pt}{12.6pt}\\selectfont}');
    expect(p110).not.toContain('\\fontsize{10.5pt}');
    expect(p105).not.toBe(p110);

    const fonts = new Set(
      (['lmodern', 'tgtermes', 'tgheros', 'charter'] as const).map((fontId) =>
        buildBoundedLatexPreamble({ ...base, fontId }).join('\n'),
      ),
    );
    expect(fonts.size).toBe(4);

    const fixture = createSyntheticFullResumeFixture();
    const classic = BUILTIN_TEMPLATES.find((t) => t.metadata.id === 'classic')!.render(fixture);
    const academic = BUILTIN_TEMPLATES.find((t) => t.metadata.id === 'academic')!.render(fixture);
    expect(classic.source).toContain('\\begin{center}');
    expect(academic.source).toContain('\\begin{flushleft}');
    expect(academic.source).toContain('\\scshape');
    expect(classic.source).not.toBe(academic.source);
  });
});

describe('PDF Title and Author metadata (RF-258)', () => {
  it('sets Title and Author from the person name in every template, never from the private resume title', () => {
    const fixture = createSyntheticFullResumeFixture();
    const named = {
      ...fixture,
      title: 'Private working title',
      contact: { ...fixture.contact, fullName: 'Jordan Taylor' },
    };
    for (const template of BUILTIN_TEMPLATES) {
      const { source } = template.render(named);
      expect(source).toContain(
        '\\hypersetup{pdftitle={Jordan Taylor - Resume},pdfauthor={Jordan Taylor}}',
      );
      expect(source).not.toContain('Private working title');
    }
  });

  it('adds no metadata for a blank name and strips characters that could break hyperref', () => {
    expect(buildBoundedLatexPreamble(createDefaultLayoutSettings()).join('\n')).not.toContain(
      'hypersetup',
    );
    const hostile = buildBoundedLatexPreamble(createDefaultLayoutSettings(), {
      pdfAuthorName: 'A}\\input{x} $%#_ José',
    }).join('\n');
    expect(hostile).toContain('pdfauthor={Ainputx José}');
    expect(hostile).not.toContain('\\input{x}');
  });
});
