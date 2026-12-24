import { describe, expect, it } from 'vitest';
import { bytesToBase64, createEmptyResumeDocument } from '../core';
import type { ResumeDocument } from '../core';
import { validateLatexSource } from '../../components/preview/busytexBrowserCompiler';
import { defaultTemplateRegistry } from './defaultRegistry';
import { renderPhotoBox, renderPhotoHeaderTemplate } from './photoHeaderTemplate';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

function withPhoto(
  document: ResumeDocument,
  shape?: 'circle' | 'square',
  altText?: string,
): ResumeDocument {
  return {
    ...document,
    layout: {
      ...document.layout,
      templateId: 'photoHeader',
      ...(shape ? { photoShape: shape } : {}),
    },
    photo: {
      jpegBase64: bytesToBase64(JPEG),
      widthPx: 400,
      heightPx: 400,
      ...(altText ? { altText } : {}),
    },
  };
}

describe('photoHeader template (RF-316)', () => {
  const base = createSyntheticFullResumeFixture();

  it('is registered and, with the sidebar template, the only one that supports photos', () => {
    const list = defaultTemplateRegistry.list();
    expect(list.find((m) => m.id === 'photoHeader')?.supportsPhoto).toBe(true);
    expect(list.filter((m) => m.supportsPhoto).map((m) => m.id)).toEqual([
      'photoHeader',
      'photoSidebar',
      'europassStyle',
    ]);
  });

  it('without a photo renders no image, no graphicx and no PDF literals', () => {
    const source = renderPhotoHeaderTemplate(base).source;
    expect(source).not.toContain('graphicx');
    expect(source).not.toContain('photo.jpg');
    expect(source).not.toContain('pdfliteral');
    expect(source).toContain('\\begin{flushleft}');
  });

  it('with a photo includes photo.jpg exactly once, circle by default', () => {
    const source = renderPhotoHeaderTemplate(withPhoto(base)).source;
    expect(source.match(/photo\.jpg/g)).toHaveLength(1);
    expect(source).toContain('\\usepackage{graphicx}');
    expect(source).toContain('\\newbox\\rfphotobox');
    expect(source).toContain('\\pdfxform\\rfphotobox');
    // The clip path is balanced inside the form, so nothing leaks onto the page.
    expect(source.match(/\\pdfliteral\{q /g)).toHaveLength(1);
    expect(source.match(/\\pdfliteral\{Q\}/g)).toHaveLength(1);
  });

  it('square photos use no clip path', () => {
    const source = renderPhotoHeaderTemplate(withPhoto(base, 'square')).source;
    expect(source).toContain('photo.jpg');
    expect(source).not.toContain('pdfliteral');
    expect(source).not.toContain('pdfxform');
    expect(renderPhotoBox('square')).toBe(
      '\\mbox{\\includegraphics[width=80bp,height=80bp]{photo.jpg}}',
    );
  });

  it('never puts the alt text, base64 data or banned packages in the source', () => {
    const source = renderPhotoHeaderTemplate(
      withPhoto(base, 'circle', 'Smiling \\write18{id} person'),
    ).source;
    expect(source).not.toContain('Smiling');
    expect(source).not.toContain(bytesToBase64(JPEG));
    expect(source).not.toMatch(/tikz|xcolor|write18|shell-escape/);
  });

  it('passes the compiler source checks with and without a photo', () => {
    expect(validateLatexSource(renderPhotoHeaderTemplate(base).source)).toEqual([]);
    expect(validateLatexSource(renderPhotoHeaderTemplate(withPhoto(base)).source)).toEqual([]);
  });

  it('puts the name and contact lines before the first section, so extraction reads them first', () => {
    const source = renderPhotoHeaderTemplate(withPhoto(base)).source;
    const name = source.indexOf(base.contact.fullName.split(' ')[0]!);
    const firstSection = source.indexOf('\\large\\bfseries');
    const photo = source.indexOf('photo.jpg');
    expect(name).toBeGreaterThan(-1);
    expect(name).toBeLessThan(photo);
    expect(photo).toBeLessThan(firstSection);
  });

  it('escapes a hostile name and renders nothing for a blank one', () => {
    const hostile = createEmptyResumeDocument('t');
    const source = renderPhotoHeaderTemplate({
      ...withPhoto(hostile),
      contact: { ...hostile.contact, fullName: 'A & B \\write18{x} #1' },
    }).source;
    expect(source).toContain('A \\& B');
    expect(source).not.toContain('\\write18{x}');
    const blank = renderPhotoHeaderTemplate(withPhoto(createEmptyResumeDocument('t'))).source;
    expect(blank).not.toContain('\\LARGE');
  });

  it('is deterministic', () => {
    const doc = withPhoto(base);
    expect(renderPhotoHeaderTemplate(doc).source).toBe(renderPhotoHeaderTemplate(doc).source);
  });
});
