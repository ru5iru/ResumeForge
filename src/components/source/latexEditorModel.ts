import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  HighlightStyle,
  StreamLanguage,
  StringStream,
  syntaxHighlighting,
  type StreamParser,
} from '@codemirror/language';
import { EditorState, type Extension } from '@codemirror/state';
import { tags } from '@lezer/highlight';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';

interface LatexParserState {
  inMath: boolean;
}

const STRUCTURAL_COMMANDS = new Set([
  '\\documentclass',
  '\\usepackage',
  '\\begin',
  '\\end',
  '\\section',
  '\\section*',
  '\\subsection',
  '\\subsection*',
  '\\subsubsection',
  '\\item',
  '\\newcommand',
  '\\renewcommand',
]);

const latexStreamParser: StreamParser<LatexParserState> = {
  name: 'latex',
  startState(): LatexParserState {
    return { inMath: false };
  },
  token(stream, state): string | null {
    if (stream.eatSpace()) {
      return null;
    }

    if (stream.peek() === '%') {
      stream.skipToEnd();
      return 'comment';
    }

    if (stream.peek() === '\\') {
      stream.next();
      if (stream.eatWhile(/[a-zA-Z@]/)) {
        stream.eat('*');
        const cmd = stream.current();
        return STRUCTURAL_COMMANDS.has(cmd) ? 'keyword' : 'tagName';
      }
      if (!stream.eol()) {
        stream.next();
      }
      return 'escape';
    }

    if (stream.peek() === '$') {
      stream.next();
      stream.eat('$');
      state.inMath = !state.inMath;
      return 'atom';
    }

    if (stream.eat(/[{}[\]]/)) {
      return 'bracket';
    }

    stream.next();
    return state.inMath ? 'number' : null;
  },
};

export const latexLanguage = StreamLanguage.define(latexStreamParser);

/**
 * Syntax colours come from the app's theme tokens so every token meets WCAG AA (4.5:1) on the
 * editor background in both light and dark themes (RF-212). The default CodeMirror palette
 * is light-only and measured 1.2 to 1.75:1 in the dark theme.
 */
export const latexHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--rf-accent)', fontWeight: '600' },
  { tag: tags.tagName, color: 'var(--rf-warning)' },
  { tag: tags.comment, color: 'var(--rf-text-muted)', fontStyle: 'italic' },
  { tag: tags.atom, color: 'var(--rf-success)' },
  { tag: tags.number, color: 'var(--rf-success)' },
  { tag: tags.escape, color: 'var(--rf-text-secondary)' },
  { tag: tags.bracket, color: 'var(--rf-text-secondary)' },
]);

export const latexEditorTheme = EditorView.theme({
  '.cm-activeLine': { backgroundColor: 'var(--rf-surface-muted)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--rf-surface-muted)' },
  '.cm-gutters': {
    backgroundColor: 'var(--rf-surface-muted)',
    color: 'var(--rf-text-secondary)',
    borderRight: '1px solid var(--rf-border)',
  },
});

export interface LatexEditorExtensionsOptions {
  readonly ariaLabel?: string;
  readonly readOnly?: boolean;
  readonly onChange?: (nextValue: string) => void;
}

export const DEFAULT_LATEX_EDITOR_ARIA_LABEL = 'LaTeX source editor';

export function buildLatexContentAttributes(
  ariaLabel: string = DEFAULT_LATEX_EDITOR_ARIA_LABEL,
  readOnly = false,
): Record<string, string> {
  return {
    'aria-label': ariaLabel,
    role: 'textbox',
    'aria-multiline': 'true',
    ...(readOnly ? { 'aria-readonly': 'true' } : {}),
  };
}

export function createLatexEditorExtensions(
  options: LatexEditorExtensionsOptions = {},
): readonly Extension[] {
  const ariaLabel = options.ariaLabel ?? DEFAULT_LATEX_EDITOR_ARIA_LABEL;
  const readOnly = options.readOnly ?? false;

  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
    latexLanguage,
    syntaxHighlighting(latexHighlightStyle),
    latexEditorTheme,
    EditorView.lineWrapping,
    EditorView.contentAttributes.of(buildLatexContentAttributes(ariaLabel, readOnly)),
    EditorState.readOnly.of(readOnly),
  ];

  if (options.onChange) {
    const onChange = options.onChange;
    extensions.push(
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChange(update.state.doc.toString());
        }
      }),
    );
  }

  return extensions;
}

export function createLatexEditorState(
  initialValue: string,
  options: LatexEditorExtensionsOptions = {},
): EditorState {
  return EditorState.create({
    doc: initialValue,
    extensions: [...createLatexEditorExtensions(options)],
  });
}

export function computeExternalDocChangeSpec(
  currentDoc: string,
  nextValue: string,
): { readonly from: number; readonly to: number; readonly insert: string } | null {
  if (currentDoc === nextValue) {
    return null;
  }
  return {
    from: 0,
    to: currentDoc.length,
    insert: nextValue,
  };
}

export interface LatexTokenSlice {
  readonly text: string;
  readonly token: string | null;
}

/**
 * Deterministic token inspector for unit-testing the LaTeX stream grammar
 * using CodeMirror's real `StringStream`.
 */
export function tokenizeLatexLine(line: string): readonly LatexTokenSlice[] {
  const tokens: LatexTokenSlice[] = [];
  const state = latexStreamParser.startState!(2);
  const stream = new StringStream(line, 2, 2);

  while (!stream.eol()) {
    stream.start = stream.pos;
    const token = latexStreamParser.token(stream, state);
    if (stream.pos === stream.start) {
      stream.next();
    }
    tokens.push({ text: stream.current(), token });
  }

  return tokens;
}
