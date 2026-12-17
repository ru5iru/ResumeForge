import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompiledPreviewArtifact,
  CompilerDiagnostic,
  CompileTargetKey,
} from '../../modules/compiler';
import type { ResumeDocument, Sha256Hex, SourceMode, TemplateId } from '../../modules/core';
import { assessResumeCompleteness, downloadCurrentPdf } from '../../modules/export';
import {
  registerUpdateActivity,
  allowCompilerDownload,
  COMPILER_DOWNLOAD_SIZE_LABEL,
  isCompilerCached,
  mayDownloadCompilerUnprompted,
  startOfflineSetup,
  subscribeOfflineSetup,
} from '../../modules/offline';
import { detectUnsupportedLatexScripts } from '../../modules/templates';
import { Button, Dialog } from '../ui';
import {
  compileResumeWithBusyTex,
  type BusyTexCompileOutcome,
  type BusyTexRuntimeOptions,
} from './busytexBrowserCompiler';
import { PreviewCompilePane } from './PreviewCompilePane';
import type { CompileUiStatus } from './previewCompileModel';

/** Pause after the last saved change before an automatic refresh starts. */
const AUTO_REFRESH_DELAY_MS = 1500;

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
    options?: BusyTexRuntimeOptions,
  ) => Promise<BusyTexCompileOutcome>;
  readonly onArtifactCompiled?: (artifact: CompiledPreviewArtifact) => void;
  readonly onExported?: () => void;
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
  compileFn = compileResumeWithBusyTex,
  onArtifactCompiled,
  onExported,
  autoCompileTemplateId = null,
  onAutoCompileTriggered,
}: EditorPreviewWorkspaceProps) {
  const [compileStatus, setCompileStatus] = useState<CompileUiStatus>('idle');
  const [lastSuccessfulArtifact, setLastSuccessfulArtifact] =
    useState<CompiledPreviewArtifact | null>(null);
  const [diagnostics, setDiagnostics] = useState<readonly CompilerDiagnostic[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [progressMessage, setProgressMessage] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<
    | { readonly kind: 'compile' }
    | { readonly kind: 'export'; readonly artifact: CompiledPreviewArtifact }
    | null
  >(null);
  const abortRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);
  const lastAutoCompiledKeyRef = useRef<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const hasCompiledRef = useRef(false);
  const lastCompileKeyRef = useRef<string | null>(null);
  const handleCompileRef = useRef<() => void>(() => {});
  const onAutoCompileTriggeredRef = useRef(onAutoCompileTriggered);

  // An application update must not reload the page while a PDF is being generated (RF-205).
  useEffect(
    () =>
      registerUpdateActivity('preview-compile', {
        isCompiling: () => compileStatus === 'compiling',
      }),
    [compileStatus],
  );

  // Unknown (null) until checked, so the notice never flashes for people who have the compiler.
  const [compilerCached, setCompilerCached] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    const check = () =>
      void isCompilerCached().then((cached) => {
        if (active) setCompilerCached(cached);
      });
    check();
    const unsubscribe = subscribeOfflineSetup(check);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const completeness = useMemo(
    () => assessResumeCompleteness(document, { sourceMode, customSource: activeSource }),
    [document, sourceMode, activeSource],
  );

  const scriptWarningMessage = useMemo(() => {
    const warnings = detectUnsupportedLatexScripts(activeSource);
    if (warnings.length === 0) return null;
    return warnings.map((w) => w.message).join(' ');
  }, [activeSource]);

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
    hasCompiledRef.current = true;
    lastCompileKeyRef.current = `${expectedTarget.revision}:${expectedTarget.sourceHash}:${expectedTarget.templateId}:${expectedTarget.templateVersion}`;

    setCompileStatus('compiling');
    setProgressMessage('Preparing local LaTeX compiler…');
    setErrorMessage(null);
    setDiagnostics([]);
    setExportNotice(null);

    // Download once through the verified cache first, so the compiler is not fetched twice.
    const prepare = async () => {
      if (!import.meta.env.PROD || (await isCompilerCached())) return;
      allowCompilerDownload();
      setProgressMessage(`Downloading the PDF compiler (${COMPILER_DOWNLOAD_SIZE_LABEL})…`);
      await startOfflineSetup();
    };

    const run = async () => {
      await prepare();
      if (controller.signal.aborted || seq !== sequenceRef.current) return null;
      return compileFn(
        {
          document,
          target: expectedTarget,
          source: activeSource,
          mode: sourceMode,
        },
        controller.signal,
        {
          onProgress: (msg) => {
            if (seq === sequenceRef.current) {
              setProgressMessage(msg);
            }
          },
        },
      );
    };

    void run().then((outcome) => {
      if (!outcome || seq !== sequenceRef.current) {
        return;
      }

      setProgressMessage(null);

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
      queueMicrotask(async () => {
        onAutoCompileTriggeredRef.current?.();
        // An automatic compile must not start the download nobody asked for.
        if (import.meta.env.PROD && !(await mayDownloadCompilerUnprompted())) return;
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

  // After the first compile, keep the preview current: when the saved content or source changes,
  // refresh once the person pauses. A failed or cancelled run is not retried until something changes.
  const currentCompileKey = `${expectedTarget.revision}:${expectedTarget.sourceHash}:${expectedTarget.templateId}:${expectedTarget.templateVersion}`;
  useEffect(() => {
    if (
      !autoRefresh ||
      !hasCompiledRef.current ||
      compileStatus === 'compiling' ||
      compileStatus === 'cancelled' ||
      scriptWarningMessage !== null ||
      lastCompileKeyRef.current === currentCompileKey
    ) {
      return;
    }
    const timer = setTimeout(() => handleCompileRef.current(), AUTO_REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoRefresh, compileStatus, currentCompileKey, scriptWarningMessage]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    sequenceRef.current += 1;
    setProgressMessage(null);
    setCompileStatus('cancelled');
  }, []);

  const performExportPdf = useCallback(
    (artifact: CompiledPreviewArtifact) => {
      const result = downloadCurrentPdf({
        resumeTitle: document.title,
        expectedTarget,
        lastSuccessfulArtifact: artifact,
        compileStatus,
      });

      if (result.ok) {
        setExportNotice(`Exported ${result.artifact.filename}`);
        setErrorMessage(null);
        onExported?.();
      } else {
        setErrorMessage(result.message);
      }
    },
    [compileStatus, document.title, expectedTarget, onExported],
  );

  const handleRequestCompile = useCallback(() => {
    if (completeness.missingName) {
      setPendingConfirmAction({ kind: 'compile' });
      return;
    }
    handleCompile();
  }, [completeness.missingName, handleCompile]);

  const handleRequestExportPdf = useCallback(
    (artifact: CompiledPreviewArtifact) => {
      if (completeness.needsWarning) {
        setPendingConfirmAction({ kind: 'export', artifact });
        return;
      }
      performExportPdf(artifact);
    },
    [completeness.needsWarning, performExportPdf],
  );

  const handleConfirmPendingAction = useCallback(() => {
    const action = pendingConfirmAction;
    setPendingConfirmAction(null);
    if (!action) return;
    if (action.kind === 'compile') {
      handleCompile();
    } else {
      performExportPdf(action.artifact);
    }
  }, [handleCompile, pendingConfirmAction, performExportPdf]);

  return (
    <div data-slot="editor-preview-workspace" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(event) => setAutoRefresh(event.target.checked)}
            className="accent-accent"
          />
          Refresh the preview automatically after changes are saved
        </label>
        {exportNotice ? (
          <p role="status" className="m-0 text-xs font-medium text-success">
            {exportNotice}
          </p>
        ) : null}
      </div>

      <PreviewCompilePane
        expectedTarget={expectedTarget}
        sourceMode={sourceMode}
        lastSuccessfulArtifact={lastSuccessfulArtifact}
        compileStatus={compileStatus}
        diagnostics={diagnostics}
        errorMessage={errorMessage}
        exportBlockedReason={scriptWarningMessage}
        incompleteWarningMessage={completeness.summaryMessage}
        progressMessage={progressMessage}
        onCompile={handleRequestCompile}
        downloadNotice={
          compilerCached === false
            ? `The first compile downloads the PDF compiler (${COMPILER_DOWNLOAD_SIZE_LABEL}).`
            : null
        }
        onCancel={handleCancel}
        onExportPdf={handleRequestExportPdf}
      />

      <Dialog
        open={pendingConfirmAction !== null}
        onClose={() => setPendingConfirmAction(null)}
        title={
          pendingConfirmAction?.kind === 'compile'
            ? 'Compile an incomplete resume?'
            : 'Export an incomplete resume?'
        }
        description="Some key information is still missing from this resume."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setPendingConfirmAction(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleConfirmPendingAction}>
              {pendingConfirmAction?.kind === 'compile' ? 'Compile anyway' : 'Export anyway'}
            </Button>
          </>
        }
      >
        <ul className="m-0 list-disc space-y-1 pl-5 text-sm text-text-secondary">
          {completeness.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
