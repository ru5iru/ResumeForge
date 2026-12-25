import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../core';
import type { AccentColorId, ResumeDocument } from '../core';
import { validateLatexSource } from '../../components/preview/busytexBrowserCompiler';
import { defaultTemplateRegistry } from './defaultRegistry';
import { renderCreativeTemplate } from './creativeTemplate';
import { renderExecutiveTemplate } from './executiveTemplate';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

function withAccent(document: ResumeDocument, accent: AccentColorId): ResumeDocument {
  return { ...document, layout: { ...document.layout, accent } };
}

const base = createSyntheticFullResumeFixture();

describe('executive and creative templates (RF-319)', () => {
  it('are registered single-column, photo-less templates', () => {
    for (const id of ['executive', 'creative']) {
      const meta = defaultTemplateRegistry.list().find((m) => m.id === id);
      expect(meta?.singleColumn).toBe(true);
      expect(meta?.supportsPhoto).toBeUndefined();
    }
  });

  it('never reference an image even when the document has a photo', () => {
    const doc = {
      ...base,
      photo: { jpegBase64: '/9j/AAAA', widthPx: 400, heightPx: 400 },
    } as ResumeDocument;
    for (const render of [renderExecutiveTemplate, renderCreativeTemplate]) {
      const source = render(doc).source;
      expect(source).not.toContain('photo.jpg');
      expect(source).not.toContain('includegraphics');
    }
  });

  it('use the accent for rules and name or band, and nothing accent-coloured when none', () => {
    const navyExec = renderExecutiveTemplate(withAccent(base, 'navy')).source;
    expect(navyExec).toContain('\\definecolor{rfaccent}');
    expect(navyExec).toContain('\\textcolor{rfaccent}');
    const plainExec = renderExecutiveTemplate(withAccent(base, 'none')).source;
    expect(plainExec).not.toContain('rfaccent');

    const navyCreative = renderCreativeTemplate(withAccent(base, 'navy')).source;
    expect(navyCreative).toContain('\\definecolor{rfband}{rgb}{0.078,0.212,0.365}');
    expect(navyCreative).not.toContain('colorlet');
    const plainCreative = renderCreativeTemplate(withAccent(base, 'none')).source;
    expect(plainCreative).toContain('\\definecolor{rfband}{rgb}{0.100,0.100,0.100}');
    expect(plainCreative).not.toContain('rfaccent');
  });

  it('use only color.sty commands and never upper-case a coloured heading', () => {
    for (const render of [renderExecutiveTemplate, renderCreativeTemplate]) {
      for (const accent of ['none', 'navy'] as const) {
        const source = render(withAccent(base, accent)).source;
        // \colorlet is xcolor; \MakeUppercase would also upper-case colour names inside \textcolor.
        expect(source).not.toMatch(/\\colorlet|\\MakeUppercase|\\usepackage\[[^\]]*\]\{color\}/);
      }
    }
  });

  it('write the name and contact in the header before the first section', () => {
    for (const render of [renderExecutiveTemplate, renderCreativeTemplate]) {
      const source = render(base).source;
      const first = base.contact.fullName.split(' ')[0]!;
      expect(source.indexOf(first)).toBeGreaterThan(-1);
      expect(source.indexOf(first)).toBeLessThan(source.indexOf('Summary'));
    }
  });

  it('print no band and no name for a blank name, and no rows for an empty resume', () => {
    const empty = createEmptyResumeDocument();
    const creative = renderCreativeTemplate(empty).source;
    expect(creative).not.toContain('\\colorbox');
    expect(creative).toContain('\\mbox{}');
    expect(renderExecutiveTemplate(empty).source).not.toContain('\\Huge');
  });

  it('escape hostile names and pass source validation without clip or shrink macros', () => {
    const hostile = {
      ...base,
      contact: { ...base.contact, fullName: 'A & B_% #{x}' },
    };
    for (const render of [renderExecutiveTemplate, renderCreativeTemplate]) {
      const source = render(hostile).source;
      expect(source).toContain('A \\& B\\_\\% \\#\\{x\\}');
      expect(findForbiddenClipOrShrinkMacros(source)).toEqual([]);
      expect(validateLatexSource(source)).toEqual([]);
      expect(source).not.toMatch(/tikz|xcolor|write18/);
    }
  });
});
