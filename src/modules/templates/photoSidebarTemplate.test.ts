import { describe, expect, it } from 'vitest';
import { bytesToBase64, createEmptyResumeDocument } from '../core';
import type { ResumeDocument } from '../core';
import { validateLatexSource } from '../../components/preview/busytexBrowserCompiler';
import { defaultTemplateRegistry } from './defaultRegistry';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import {
  PHOTO_SIDEBAR_SECTION_KEYS,
  estimateSidebarLines,
  renderPhotoSidebarTemplate,
} from './photoSidebarTemplate';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

function withPhoto(document: ResumeDocument, shape?: 'circle' | 'square'): ResumeDocument {
  return {
    ...document,
    layout: {
      ...document.layout,
      templateId: 'photoSidebar',
      ...(shape ? { photoShape: shape } : {}),
    },
    photo: { jpegBase64: bytesToBase64(JPEG), widthPx: 400, heightPx: 400, altText: 'Private alt' },
  };
}

describe('photoSidebar template (RF-317)', () => {
  const base = createSyntheticFullResumeFixture();

  it('is registered as a two-column photo template', () => {
    const meta = defaultTemplateRegistry.list().find((m) => m.id === 'photoSidebar');
    expect(meta?.singleColumn).toBe(false);
    expect(meta?.supportsPhoto).toBe(true);
    expect(meta?.description).toMatch(/two columns/i);
  });

  it('writes the name and contact first, then the sidebar box, then the main column list', () => {
    const source = renderPhotoSidebarTemplate(withPhoto(base)).source;
    const name = source.indexOf(base.contact.fullName.split(' ')[0]!);
    const photo = source.indexOf('photo.jpg');
    const sidebarSkills = source.indexOf('\\bfseries\\sffamily Skills');
    const list = source.indexOf('\\begin{list}');
    const summary = source.indexOf('\\bfseries\\sffamily Summary');
    expect(name).toBeGreaterThan(-1);
    expect([name, photo, sidebarSkills, list, summary].every((n) => n > -1)).toBe(true);
    expect(name).toBeLessThan(photo);
    expect(photo).toBeLessThan(sidebarSkills);
    expect(sidebarSkills).toBeLessThan(list);
    expect(list).toBeLessThan(summary);
  });

  it('never wraps the main column in a minipage, which cannot split across pages', () => {
    const source = renderPhotoSidebarTemplate(withPhoto(base)).source;
    expect(source).not.toContain('\\begin{minipage}');
    expect(source).toContain('\\begin{list}');
    expect(source).toContain('\\end{list}');
  });

  it('puts only skills, languages and certifications in the sidebar', () => {
    const source = renderPhotoSidebarTemplate(withPhoto(base)).source;
    const split = source.indexOf('\\begin{list}');
    expect(split).toBeGreaterThan(0);
    const sidebar = source.slice(0, split);
    const main = source.slice(split);
    const heading = (name: string) => `\\bfseries\\sffamily ${name}}`;
    for (const name of ['Summary', 'Experience']) {
      expect(main).toContain(heading(name));
      expect(sidebar).not.toContain(heading(name));
    }
    for (const name of ['Skills']) {
      expect(sidebar).toContain(heading(name));
      expect(main).not.toContain(heading(name));
    }
    expect(PHOTO_SIDEBAR_SECTION_KEYS).toEqual(['skills', 'languages', 'certifications']);
  });

  it('moves a long skills list to the main column so the sidebar cannot run off the page', () => {
    const long = withPhoto({
      ...base,
      skills: base.skills.map((group, index) =>
        index === 0
          ? {
              ...group,
              items: Array.from({ length: 60 }, (_, i) => ({
                id: `s${i}`,
                text: `Long skill name ${i}`,
              })),
            }
          : group,
      ),
    });
    const source = renderPhotoSidebarTemplate(long).source;
    const split = source.indexOf('\\begin{list}');
    expect(source.slice(0, split)).not.toContain('\\bfseries\\sffamily Skills}');
    expect(source.slice(split)).toContain('\\bfseries\\sffamily Skills}');
    expect(source.slice(split)).toContain('Long skill name 59');
  });

  it('estimates sidebar lines from the rendered text', () => {
    expect(estimateSidebarLines('')).toBe(0);
    expect(estimateSidebarLines('\\textbf{abc}')).toBe(1);
    expect(estimateSidebarLines(`x ${'word '.repeat(40)}`)).toBeGreaterThanOrEqual(8);
    expect(estimateSidebarLines('\\item a\n\\item b')).toBe(3);
  });

  it('honours a custom section order inside the main column', () => {
    const reordered = withPhoto({
      ...base,
      sectionOrder: [...base.sectionOrder].reverse(),
    });
    const source = renderPhotoSidebarTemplate(reordered).source;
    const main = source.slice(source.indexOf('\\begin{list}'));
    expect(main.indexOf('Experience')).toBeLessThan(main.indexOf('Summary'));
  });

  it('with no photo has no image or graphicx, and with a photo exactly one include', () => {
    const none = renderPhotoSidebarTemplate(base).source;
    expect(none).not.toMatch(/graphicx|photo\.jpg|pdfliteral/);
    const circle = renderPhotoSidebarTemplate(withPhoto(base)).source;
    expect(circle.match(/photo\.jpg/g)).toHaveLength(1);
    expect(circle).toContain('\\pdfxform\\rfphotobox');
    const square = renderPhotoSidebarTemplate(withPhoto(base, 'square')).source;
    expect(square).not.toContain('pdfliteral');
  });

  it('never leaks the alt text or image data and passes the source checks', () => {
    for (const doc of [base, withPhoto(base), withPhoto(base, 'square')]) {
      const source = renderPhotoSidebarTemplate(doc).source;
      expect(source).not.toContain('Private alt');
      expect(source).not.toContain(bytesToBase64(JPEG));
      expect(source).not.toMatch(/tikz|xcolor|write18/);
      expect(validateLatexSource(source)).toEqual([]);
      expect(findForbiddenClipOrShrinkMacros(source)).toEqual([]);
    }
  });

  it('renders an empty resume, a blank name and a hostile name safely', () => {
    const empty = renderPhotoSidebarTemplate(withPhoto(createEmptyResumeDocument('t'))).source;
    expect(empty).not.toContain('\\LARGE');
    expect(empty).toContain('\\end{document}');
    const hostile = renderPhotoSidebarTemplate({
      ...base,
      contact: { ...base.contact, fullName: 'A & B \\write18{x}' },
    }).source;
    expect(hostile).toContain('A \\& B');
    expect(hostile).not.toContain('\\write18{x}');
  });
});
