import { EditorView } from '@codemirror/view';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  buildLatexContentAttributes,
  computeExternalDocChangeSpec,
  createLatexEditorState,
  DEFAULT_LATEX_EDITOR_ARIA_LABEL,
} from './latexEditorModel';

export interface LatexCodeEditorProps {
  readonly value: string;
  readonly onChange?: (nextValue: string) => void;
  readonly ariaLabel?: string;
  readonly readOnly?: boolean;
  readonly id?: string;
}

export function LatexCodeEditor({
  value,
  onChange,
  ariaLabel = DEFAULT_LATEX_EDITOR_ARIA_LABEL,
  readOnly = false,
  id,
}: LatexCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null);
  const onChangeRef = useRef(onChange);
  const initialValueRef = useRef(value);
  const [editorMounted, setEditorMounted] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // A layout effect, so the plain-text fallback leaves in the same commit that CodeMirror
  // appears in. Until then the panel would briefly hold two controls with the same name (RF-263).
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    const state = createLatexEditorState(initialValueRef.current, {
      ariaLabel,
      readOnly,
      onChange: (nextValue) => {
        onChangeRef.current?.(nextValue);
      },
    });

    const view = new EditorView({
      state,
      parent: host,
    });
    viewRef.current = view;

    // Someone who started typing in the fallback keeps their place in the real editor.
    const fallbackHadFocus =
      fallbackRef.current !== null && document.activeElement === fallbackRef.current;
    setEditorMounted(true);
    if (fallbackHadFocus) {
      view.focus();
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [ariaLabel, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const changeSpec = computeExternalDocChangeSpec(view.state.doc.toString(), value);
    if (changeSpec) {
      view.dispatch({ changes: changeSpec });
    }
  }, [value]);

  const lineCount = value.length === 0 ? 1 : value.split('\n').length;
  const contentAttrs = buildLatexContentAttributes(ariaLabel, readOnly);

  return (
    <div
      data-slot="latex-code-editor"
      data-line-count={lineCount}
      data-readonly={readOnly ? 'true' : 'false'}
      className="overflow-hidden rounded-md border border-border bg-surface shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-3 py-2">
        <span className="rf-folio">LaTeX source</span>
        <span className="rf-folio">
          {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          {readOnly ? ' · read-only' : ''}
        </span>
      </div>
      {readOnly ? null : (
        <p
          data-slot="latex-editor-keyboard-hint"
          className="m-0 border-b border-border px-3 py-1.5 text-xs text-text-secondary"
        >
          Keyboard: Tab indents a line inside the editor. To leave it, press Esc, then Tab.
        </p>
      )}
      <div className="min-h-64 font-mono text-xs text-text" ref={hostRef} />
      {!editorMounted ? (
        <textarea
          ref={fallbackRef}
          {...(id ? { id } : {})}
          value={value}
          readOnly={readOnly}
          aria-label={contentAttrs['aria-label']}
          role={contentAttrs.role}
          aria-multiline="true"
          {...(readOnly ? { 'aria-readonly': 'true' as const } : {})}
          onChange={(event) => onChange?.(event.target.value)}
          className="block min-h-64 w-full resize-y border-0 bg-surface p-4 font-mono text-xs leading-relaxed text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        />
      ) : null}
    </div>
  );
}
