import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompiledPreviewArtifact,
  CompilerDiagnostic,
  CompileTargetKey,
} from '../../modules/compiler';
import type { ResumeDocument, Sha256Hex, SourceMode, TemplateId } from '../../modules/core';
import { downloadCurrentPdf } from '../../modules/export';
import {
  compileResumeToLocalPdf,
  detectUnencodablePdfCharacters,
  formatUnencodablePdfCharactersMessage,
  type LocalCompileOutcome,
} from './localPreviewCompiler';
import { PreviewCompilePane } from './PreviewCompilePane';
import type { CompileUiStatus } from './previewCompileModel';

export interface EditorPreviewWorkspaceProps {
  readonly document: ResumeDocument;
  readonly activeSource: string;
  readonly activeSourceHash: Sha256Hex;
  readonly sourceMode: SourceMode;
  readonly templateId: TemplateId;
  readonly templateVersion: string;
  readonly compileFn?: (
    input: {
      readonly document: ResumeDocument;
      readonly target: CompileTargetKey;
      readonly source: string;
      readonly mode: SourceMode;
    },
    signal?: AbortSignal,
  ) => Promise<LocalCompileOutcome>;
  readonly onArtifactCompiled?: (artifact: CompiledPreviewArtifact) => void;
  readonly autoCompileTemplateId?: TemplateId | null;
  readonly onAutoCompileTriggered?: () => void;
}

export function EditorPreviewWorkspace({
  document,
  activeSource,
  activeSourceHash,
  sourceMode,
  templateId,
  templateVersion,
  compileFn = compileResumeToLocalPdf,
  onArtifactCompiled,
  autoCompileTemplateId = null,
  onAutoCompileTriggered,
}: EditorPreviewWorkspaceProps) {
  const [compileStatus, setCompileStatus] = useState<CompileUiStatus>('idle');
  const [lastSuccessfulArtifact, setLastSuccessfulArtifact] =
    useState<CompiledPreviewArtifact | null>(null);
  const [diagnostics, setDiagnostics] = useState<readonly CompilerDiagnostic[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const lastAutoCompiledKeyRef = useRef<string | null>(null);
  const handleCompileRef = useRef<() => void>(() => {});
  const onAutoCompileTriggeredRef = useRef(onAutoCompileTriggered);

  const unencodableChars = useMemo(
    () =>
      detectUnencodablePdfCharacters({
        document,
        source: activeSource,
        mode: sourceMode,
      }),
    [activeSource, document, sourceMode],
  );

  const exportBlockedReason = useMemo(
    () =>
      unencodableChars.length > 0 ? formatUnencodablePdfCharactersMessage(unencodableChars) : null,
    [unencodableChars],
  );

  const expectedTarget = useMemo<CompileTargetKey>(
    () => ({
      resumeId: document.id,
      revision: document.revision,
      sourceHash: activeSourceHash,
      templateId,
      templateVersion,
    }),
    [document.id, document.revision, activeSourceHash, templateId, templateVersion],
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleCompile = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++sequenceRef.current;

    setCompileStatus('compiling');
    setErrorMessage(null);
    setDiagnostics([]);
    setExportNotice(null);

    void compileFn(
      {
        document,
        target: expectedTarget,
        source: activeSource,
        mode: sourceMode,
      },
      controller.signal,
    ).then((outcome) => {
      if (seq !== sequenceRef.current) {
        return;
      }

      if (outcome.ok) {
        setLastSuccessfulArtifact(outcome.artifact);
        setCompileStatus('succeeded');
        setDiagnostics([]);
        setErrorMessage(null);
        onArtifactCompiled?.(outcome.artifact);
        return;
      }

      if (outcome.cancelled) {
        setCompileStatus('cancelled');
        setErrorMessage(null);
        setDiagnostics([]);
        return;
      }

      setCompileStatus('failed');
      setErrorMessage(outcome.errorMessage);
      setDiagnostics(outcome.diagnostics);
    });
  }, [activeSource, compileFn, document, expectedTarget, onArtifactCompiled, sourceMode]);

  useEffect(() => {
    handleCompileRef.current = handleCompile;
  }, [handleCompile]);

  useEffect(() => {
    onAutoCompileTriggeredRef.current = onAutoCompileTriggered;
  }, [onAutoCompileTriggered]);

  useEffect(() => {
    if (
      autoCompileTemplateId &&
      sourceMode === 'generated' &&
      templateId === autoCompileTemplateId &&
      document.layout.templateId === autoCompileTemplateId
    ) {
      const compileKey = `${document.id}:${document.revision}:${templateId}:${activeSourceHash}`;
      if (lastAutoCompiledKeyRef.current === compileKey) {
        return;
      }
      lastAutoCompiledKeyRef.current = compileKey;
      queueMicrotask(() => {
        onAutoCompileTriggeredRef.current?.();
        handleCompileRef.current();
      });
    }
  }, [
    activeSourceHash,
    autoCompileTemplateId,
    document.id,
    document.layout.templateId,
    document.revision,
    sourceMode,
    templateId,
  ]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    sequenceRef.current += 1;
    setCompileStatus('cancelled');
  }, []);

  const handleExportPdf = useCallback(
    (artifact: CompiledPreviewArtifact) => {
      if (exportBlockedReason) {
        setErrorMessage(exportBlockedReason);
        return;
      }

      const result = downloadCurrentPdf({
        resumeTitle: document.title,
        expectedTarget,
        lastSuccessfulArtifact: artifact,
        compileStatus,
      });

      if (result.ok) {
        setExportNotice(`Exported ${result.artifact.filename}`);
        setErrorMessage(null);
      } else {
        setErrorMessage(result.message);
      }
    },
    [compileStatus, document.title, expectedTarget, exportBlockedReason],
  );

  return (
    <div data-slot="editor-preview-workspace" className="flex flex-col gap-3">
      {exportNotice ? (
        <p role="status" className="m-0 text-xs font-medium text-success">
          {exportNotice}
        </p>
      ) : null}

      <PreviewCompilePane
        expectedTarget={expectedTarget}
        lastSuccessfulArtifact={lastSuccessfulArtifact}
        compileStatus={compileStatus}
        diagnostics={diagnostics}
        errorMessage={errorMessage}
        exportBlockedReason={exportBlockedReason}
        onCompile={handleCompile}
        onCancel={handleCancel}
        onExportPdf={handleExportPdf}
      />
    </div>
  );
}
