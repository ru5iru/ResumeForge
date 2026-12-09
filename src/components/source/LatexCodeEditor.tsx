import { EditorView } from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';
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
  const onChangeRef = useRef(onChange);
  const initialValueRef = useRef(value);
  const [editorMounted, setEditorMounted] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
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

    const frameId = requestAnimationFrame(() => {
      setEditorMounted(true);
    });

    return () => {
      cancelAnimationFrame(frameId);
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
      className="rf-latex-editor"
      data-slot="latex-code-editor"
      data-line-count={lineCount}
      data-readonly={readOnly ? 'true' : 'false'}
    >
      <div className="rf-latex-editor-host" ref={hostRef} />
      {!editorMounted ? (
        <textarea
          {...(id ? { id } : {})}
          className="rf-latex-editor-fallback"
          value={value}
          readOnly={readOnly}
          aria-label={contentAttrs['aria-label']}
          role={contentAttrs.role}
          aria-multiline="true"
          {...(readOnly ? { 'aria-readonly': 'true' as const } : {})}
          onChange={(event) => onChange?.(event.target.value)}
        />
      ) : null}
    </div>
  );
}
