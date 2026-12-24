import { describe, expect, it } from 'vitest';
import { bytesToBase64, createEmptyResumeDocument } from '../core';
import type { ResumeDocument } from '../core';
import { validateLatexSource } from '../../components/preview/busytexBrowserCompiler';
import { defaultTemplateRegistry } from './defaultRegistry';
import { renderEuropassStyleTemplate } from './europassStyleTemplate';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

function withPhoto(document: ResumeDocument, shape?: 'circle' | 'square'): ResumeDocument {
  return {
    ...document,
    layout: {
      ...document.layout,
      templateId: 'europassStyle',
      ...(shape ? { photoShape: shape } : {}),
    },
    photo: { jpegBase64: bytesToBase64(JPEG), widthPx: 400, heightPx: 400, altText: 'Private alt' },
  };
}

describe('europassStyle template (RF-318)', () => {
  const base = createSyntheticFullResumeFixture();

  it('is registered as a photo template and is honest about side-by-side labels', () => {
    const meta = defaultTemplateRegistry.list().find((m) => m.id === 'europassStyle');
    expect(meta?.supportsPhoto).toBe(true);
    expect(meta?.singleColumn).toBe(false);
    expect(meta?.description).toMatch(/side-by-side labels/i);
    expect(meta?.description).toMatch(/not an official europass/i);
  });

  it('writes the name, then each label before its content, in document order', () => {
    const source = renderEuropassStyleTemplate(withPhoto(base)).source;
    const order = ['Summary', 'Experience', 'Education'].map((h) =>
      source.indexOf(`\\item[{\\bfseries\\sffamily\\small ${h}}]`),
    );
    expect(order.every((n) => n > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(source.indexOf(base.contact.fullName.split(' ')[0]!)).toBeLessThan(order[0]!);
  });

  it('closes every labelled row and never wraps a row in a table', () => {
    const source = renderEuropassStyleTemplate(base).source;
    const opens = (source.match(/\\begin\{list\}/g) ?? []).length;
    expect(opens).toBeGreaterThan(3);
    expect((source.match(/\\end\{list\}/g) ?? []).length).toBe(opens);
    expect(source).not.toMatch(/\\begin\{(tabular|longtable|multicols)/);
  });

  it('keeps explicit hyphens from breaking across lines so compound words extract whole', () => {
    expect(renderEuropassStyleTemplate(base).source).toContain('\\exhyphenpenalty=10000');
  });

  it('references the fixed photo asset only when a photo exists', () => {
    expect(renderEuropassStyleTemplate(base).source).not.toContain('photo.jpg');
    const source = renderEuropassStyleTemplate(withPhoto(base)).source;
    expect(source).toContain('{photo.jpg}');
    expect(source).not.toContain('Private alt');
  });

  it('honours the photo shape and keeps the circle clip inside a form XObject', () => {
    const circle = renderEuropassStyleTemplate(withPhoto(base, 'circle')).source;
    expect(circle).toContain('\\pdfxform');
    const square = renderEuropassStyleTemplate(withPhoto(base, 'square')).source;
    expect(square).not.toContain('\\pdfxform');
  });

  it('uses no tikz, shell escape or clipping macros and passes source validation', () => {
    const source = renderEuropassStyleTemplate(withPhoto(base)).source;
    expect(source).not.toMatch(/tikz|xcolor|write18/);
    expect(findForbiddenClipOrShrinkMacros(source, ['\\begin{minipage}'])).toEqual([]);
    expect(validateLatexSource(source)).toEqual([]);
  });

  it('prints no name line for a blank name and renders an empty resume without rows', () => {
    const empty = createEmptyResumeDocument();
    const source = renderEuropassStyleTemplate(empty).source;
    expect(source).not.toContain('\\LARGE');
    expect(source).not.toContain('\\item[');
  });

  it('escapes hostile text in labels and content', () => {
    const doc = withPhoto({
      ...base,
      contact: { ...base.contact, fullName: 'A & B_% #{x}' },
    });
    const source = renderEuropassStyleTemplate(doc).source;
    expect(source).toContain('A \\& B\\_\\% \\#\\{x\\}');
  });
});
