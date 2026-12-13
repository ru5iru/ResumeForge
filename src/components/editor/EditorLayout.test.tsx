import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { EditorLayout } from './EditorLayout';
import {
  buildEditorSections,
  getNextSectionIndex,
  STANDARD_EDITOR_SECTIONS,
} from './editorSections';

describe('EditorLayout (RF-067)', () => {
  it('renders desktop split-pane slots, section navigation with roving tabindex, form region, and preview placeholder', () => {
    const doc = createEmptyResumeDocument('Staff Systems Engineer');

    const html = renderToStaticMarkup(
      <EditorLayout
        document={doc}
        canonicalRevision={4}
        activeSection="summary"
        saveStatus="saved"
        onSelectSection={() => {}}
        formArea={<p>Summary form slot</p>}
      />,
    );

    expect(html).toContain('data-slot="split-primary"');
    expect(html).toContain('data-slot="split-secondary"');
    expect(html).toContain('aria-label="Resume sections"');
    expect(html).toContain('data-slot="editor-section-nav"');
    expect(html).toContain('data-slot="editor-form-area"');
    expect(html).toContain('aria-label="Summary editor"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('data-section-id="summary" aria-current="step" tabindex="0"');
    expect(html).toContain('data-section-id="contact" tabindex="-1"');
    expect(html).toContain('Summary form slot');
    expect(html).toContain('data-slot="editor-preview-placeholder"');
    expect(html).toContain('Staff Systems Engineer');
    expect(html).toContain('>4</dd>');
    expect(html).toContain('Saved locally');
  });

  it('appends custom sections from the active resume document', () => {
    const base = createEmptyResumeDocument('Research Resume');
    const withCustom = {
      ...base,
      customSections: [
        {
          id: 'patents',
          heading: 'Patents',
          entries: [{ id: 'ent_1', text: 'US-1234567' }],
        },
      ],
    };

    const sections = buildEditorSections(withCustom);
    expect(sections.length).toBe(STANDARD_EDITOR_SECTIONS.length + 1);
    expect(sections.at(-1)).toEqual({
      id: 'custom:patents',
      label: 'Patents',
    });
  });

  it('computes keyboard focus navigation indices with wrap-around, Home, and End', () => {
    const total = STANDARD_EDITOR_SECTIONS.length;

    expect(getNextSectionIndex(0, 'ArrowDown', total)).toBe(1);
    expect(getNextSectionIndex(total - 1, 'ArrowDown', total)).toBe(0);
    expect(getNextSectionIndex(0, 'ArrowUp', total)).toBe(total - 1);
    expect(getNextSectionIndex(3, 'ArrowLeft', total)).toBe(2);
    expect(getNextSectionIndex(3, 'ArrowRight', total)).toBe(4);
    expect(getNextSectionIndex(5, 'Home', total)).toBe(0);
    expect(getNextSectionIndex(2, 'End', total)).toBe(total - 1);
    expect(getNextSectionIndex(2, 'Tab', total)).toBeNull();
    expect(getNextSectionIndex(0, 'ArrowDown', 0)).toBeNull();
  });
});

describe('EditorLayout workspace tabs (RF-209)', () => {
  it('renders Content, Design and Preview tabs with Content selected, design extras in their own panel, and a content footer', () => {
    const html = renderToStaticMarkup(
      <EditorLayout
        document={createEmptyResumeDocument('Tabs')}
        canonicalRevision={1}
        activeSection="summary"
        saveStatus="saved"
        onSelectSection={() => {}}
        formArea={<p>Summary form slot</p>}
        sidebarExtras={<p>Design extras slot</p>}
        contentFooter={<p>Footer slot</p>}
      />,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Editor views"');
    expect(html).toMatch(
      /role="tab"[^>]*aria-selected="true"[^>]*data-workspace-tab-button="content"/,
    );
    for (const label of ['Content', 'Design', 'Preview']) {
      expect(html).toContain(`>${label}</button>`);
    }
    expect(html).toContain('data-slot="editor-tabpanel-design"');
    expect(html.indexOf('Design extras slot')).toBeGreaterThan(
      html.indexOf('data-slot="editor-tabpanel-design"'),
    );
    expect(html.indexOf('Footer slot')).toBeLessThan(
      html.indexOf('data-slot="editor-tabpanel-design"'),
    );
    // The preview stays visible beside the editor on wide screens and is sticky
    expect(html).toContain('lg:sticky');
  });

  it('does not truncate section names (they wrap instead)', () => {
    const html = renderToStaticMarkup(
      <EditorLayout
        document={createEmptyResumeDocument('Names')}
        canonicalRevision={1}
        activeSection="contact"
        saveStatus="saved"
        onSelectSection={() => {}}
        formArea={null}
      />,
    );
    expect(html).not.toContain('class="truncate"');
    expect(html).toContain('break-words');
  });
});
