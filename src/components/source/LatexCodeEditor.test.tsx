import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LatexCodeEditor } from './LatexCodeEditor';
import {
  buildLatexContentAttributes,
  computeExternalDocChangeSpec,
  createLatexEditorState,
  DEFAULT_LATEX_EDITOR_ARIA_LABEL,
  tokenizeLatexLine,
} from './latexEditorModel';

const SAMPLE_TEX = [
  '\\documentclass[11pt]{article}',
  '% Synthetic ResumeForge sample',
  '\\begin{document}',
  '\\section*{Experience}',
  'Latency reduced by $25\\%$.',
  '\\end{document}',
].join('\n');

describe('LatexCodeEditor & CodeMirror integration (RF-109)', () => {
  it('retains edited text across CodeMirror transactions and tracks line numbers accurately', () => {
    const initialState = createLatexEditorState(SAMPLE_TEX);
    expect(initialState.doc.toString()).toBe(SAMPLE_TEX);
    expect(initialState.doc.lines).toBe(6);
    expect(initialState.doc.line(4).text).toBe('\\section*{Experience}');

    // Insert a new bullet line at the end of line 5
    const line5End = initialState.doc.line(5).to;
    const inserted = initialState.update({
      changes: { from: line5End, insert: '\nBuilt deterministic compiler.' },
    }).state;

    expect(inserted.doc.lines).toBe(7);
    expect(inserted.doc.line(6).text).toBe('Built deterministic compiler.');
    expect(inserted.doc.toString()).toContain('\\section*{Experience}');

    // External sync helper avoids no-op replacements and produces exact diff spec when changed
    expect(
      computeExternalDocChangeSpec(inserted.doc.toString(), inserted.doc.toString()),
    ).toBeNull();
    const spec = computeExternalDocChangeSpec(inserted.doc.toString(), SAMPLE_TEX);
    expect(spec).toEqual({
      from: 0,
      to: inserted.doc.length,
      insert: SAMPLE_TEX,
    });
  });

  it('tokenizes LaTeX commands, comments, braces, escapes, and math spans', () => {
    const headerTokens = tokenizeLatexLine('\\section*{Experience} % heading');
    expect(headerTokens.some((t) => t.text === '\\section*' && t.token === 'keyword')).toBe(true);
    expect(headerTokens.some((t) => t.text === '{' && t.token === 'bracket')).toBe(true);
    expect(headerTokens.some((t) => t.text === '% heading' && t.token === 'comment')).toBe(true);

    const mathTokens = tokenizeLatexLine('Speed $2x$ and \\%');
    expect(mathTokens.some((t) => t.text === '$' && t.token === 'atom')).toBe(true);
    expect(mathTokens.some((t) => t.text === '2' && t.token === 'number')).toBe(true);
    expect(mathTokens.some((t) => t.text === '\\%' && t.token === 'escape')).toBe(true);
  });

  it('exposes keyboard and screen-reader accessibility attributes in both CodeMirror and rendered markup', () => {
    const attrs = buildLatexContentAttributes('Custom LaTeX source', true);
    expect(attrs).toEqual({
      'aria-label': 'Custom LaTeX source',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-readonly': 'true',
    });

    const html = renderToStaticMarkup(
      <LatexCodeEditor id="resume-tex-source" value={SAMPLE_TEX} readOnly />,
    );

    expect(html).toContain('data-slot="latex-code-editor"');
    expect(html).toContain('data-line-count="6"');
    expect(html).toContain(`aria-label="${DEFAULT_LATEX_EDITOR_ARIA_LABEL}"`);
    expect(html).toContain('role="textbox"');
    expect(html).toContain('aria-multiline="true"');
    expect(html).toContain('aria-readonly="true"');
    expect(html).toContain('\\documentclass[11pt]{article}');
  });
});
