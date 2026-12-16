import { useCallback, useState } from 'react';
import type {
  CompiledPreviewArtifact,
  CompilerDiagnostic,
  CompileTargetKey,
} from '../../modules/compiler';
import type { SourceMode } from '../../modules/core';
import { Button } from '../ui';
import { PdfViewer } from './PdfViewer';
import { PdfViewerControls } from './PdfViewerControls';
import {
  canExportCompiledPdf,
  evaluatePreviewFreshness,
  getPreviewStatusLabel,
  OUTDATED_PREVIEW_BANNER_MESSAGE,
  type CompileUiStatus,
} from './previewCompileModel';
import { DEFAULT_ZOOM_SCALE, type ViewerControlState } from './viewerControlsModel';

export interface PreviewCompilePaneProps {
  readonly expectedTarget: CompileTargetKey;
  readonly sourceMode?: SourceMode;
  readonly lastSuccessfulArtifact: CompiledPreviewArtifact | null;
  readonly compileStatus: CompileUiStatus;
  readonly diagnostics?: readonly CompilerDiagnostic[];
  readonly errorMessage?: string | null;
  readonly exportBlockedReason?: string | null;
  readonly incompleteWarningMessage?: string | null;
  readonly progressMessage?: string | null;
  readonly onCompile: () => void;
  readonly onCancel: () => void;
  readonly onExportPdf?: (artifact: CompiledPreviewArtifact) => void;
}

function formatSeverity(severity: string): string {
  if (!severity) return 'Notice';
  return severity.charAt(0).toUpperCase() + severity.slice(1).toLowerCase();
}

export function PreviewCompilePane({
  expectedTarget,
  sourceMode = 'generated',
  lastSuccessfulArtifact,
  compileStatus,
  diagnostics = [],
  errorMessage = null,
  exportBlockedReason = null,
  incompleteWarningMessage = null,
  progressMessage = null,
  onCompile,
  onCancel,
  onExportPdf,
}: PreviewCompilePaneProps) {
  const [viewerState, setViewerState] = useState<ViewerControlState>({
    pageNumber: 1,
    numPages: 1,
    scale: DEFAULT_ZOOM_SCALE,
    fitMode: 'custom',
  });

  const handleDocumentLoaded = useCallback((numPages: number) => {
    setViewerState((prev) => {
      const clampedPage = Math.min(prev.pageNumber, Math.max(1, numPages));
      if (prev.numPages === numPages && prev.pageNumber === clampedPage) {
        return prev;
      }
      return {
        ...prev,
        numPages,
        pageNumber: clampedPage,
      };
    });
  }, []);

  const freshness = evaluatePreviewFreshness(lastSuccessfulArtifact, expectedTarget);
  const exportAllowed =
    !exportBlockedReason &&
    canExportCompiledPdf(lastSuccessfulArtifact, expectedTarget, compileStatus);
  const statusLabel = getPreviewStatusLabel(compileStatus, freshness);
  const isCompiling = compileStatus === 'compiling';

  return (
    <section
      aria-label="PDF preview and compile controls"
      data-slot="preview-compile-pane"
      data-freshness={freshness}
      className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <div
        data-slot="preview-compile-controls"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          {sourceMode === 'custom' ? (
            <span
              data-slot="preview-custom-mode-badge"
              className="rounded-sm border border-warning/40 bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning"
            >
              Custom LaTeX mode
            </span>
          ) : null}
          <Button variant="primary" size="sm" disabled={isCompiling} onClick={onCompile}>
            Compile PDF
          </Button>
          <Button variant="secondary" size="sm" disabled={!isCompiling} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!exportAllowed}
            title={
              exportBlockedReason
                ? exportBlockedReason
                : exportAllowed
                  ? 'Download compiled PDF matching the active source'
                  : 'Recompile so the preview matches your latest source before exporting'
            }
            onClick={() => {
              if (exportAllowed && lastSuccessfulArtifact && onExportPdf) {
                onExportPdf(lastSuccessfulArtifact);
              }
            }}
          >
            Export PDF
          </Button>
        </div>

        <span className="rf-folio" data-slot="preview-compile-status" aria-live="polite">
          {statusLabel}
        </span>
      </div>

      {isCompiling && progressMessage ? (
        <div
          role="status"
          data-slot="compile-progress"
          className="rounded-sm border border-border bg-surface-muted/70 px-4 py-2 text-xs text-text-secondary"
        >
          {progressMessage}
        </div>
      ) : null}

      {exportBlockedReason ? (
        <div
          role="alert"
          data-slot="pdf-encoding-guard-alert"
          className="rounded-sm border border-danger/40 bg-danger-bg px-4 py-3 text-xs text-danger"
        >
          {exportBlockedReason}
        </div>
      ) : null}

      {incompleteWarningMessage ? (
        <div
          role="status"
          data-slot="incomplete-resume-warning"
          className="rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
        >
          <strong className="font-medium text-warning">Incomplete resume: </strong>
          {incompleteWarningMessage}
        </div>
      ) : null}

      {freshness === 'outdated' ? (
        <div
          role="status"
          data-slot="outdated-preview-banner"
          className="rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
        >
          {OUTDATED_PREVIEW_BANNER_MESSAGE}
        </div>
      ) : null}

      {errorMessage || diagnostics.length > 0 ? (
        <div
          role="alert"
          data-slot="compile-diagnostics"
          className="flex flex-col gap-2 rounded-sm border border-danger/40 bg-danger-bg p-4 text-xs text-danger"
        >
          {errorMessage ? <p className="m-0 font-medium">{errorMessage}</p> : null}
          {diagnostics.length > 0 ? (
            <ul className="m-0 list-disc space-y-1 pl-4 font-mono tabular-nums">
              {diagnostics.map((diag, idx) => (
                <li key={`${diag.severity}-${diag.line ?? 'none'}-${idx}`}>
                  <strong className="font-medium">{formatSeverity(diag.severity)}</strong>
                  {diag.line !== null ? ` (line ${diag.line})` : ''}: {diag.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <PdfViewerControls
        pageNumber={viewerState.pageNumber}
        numPages={viewerState.numPages}
        scale={viewerState.scale}
        fitMode={viewerState.fitMode}
        disabled={lastSuccessfulArtifact === null}
        onChange={setViewerState}
      />

      <PdfViewer
        pdfBytes={lastSuccessfulArtifact?.pdf ?? null}
        pageNumber={viewerState.pageNumber}
        scale={viewerState.scale}
        onDocumentLoaded={handleDocumentLoaded}
      />
    </section>
  );
}
