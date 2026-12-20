import { useCallback, useEffect, useState } from 'react';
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
  /** Shown until the compiler is on this device, so the download is never a surprise. */
  readonly downloadNotice?: string | null;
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
  downloadNotice = null,
  onCancel,
  onExportPdf,
}: PreviewCompilePaneProps) {
  const [viewerState, setViewerState] = useState<ViewerControlState>(() => {
    const isNarrowPhone = typeof window !== 'undefined' && window.innerWidth < 640;
    return {
      pageNumber: 1,
      numPages: 1,
      scale: isNarrowPhone ? 1.25 : DEFAULT_ZOOM_SCALE,
      fitMode: isNarrowPhone ? 'fit-width' : 'custom',
    };
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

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
      className="flex flex-col gap-2.5 rounded-md border border-border bg-surface p-2.5 shadow-sm sm:p-3.5"
    >
      <div
        data-slot="preview-compile-controls"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2"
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
          <Button
            variant="secondary"
            size="sm"
            data-slot="preview-fullscreen-toggle"
            disabled={lastSuccessfulArtifact === null}
            onClick={() => setIsFullscreen(true)}
          >
            Full screen
          </Button>
        </div>

        <span className="rf-folio" data-slot="preview-compile-status" aria-live="polite">
          {statusLabel}
        </span>
      </div>

      {downloadNotice ? (
        <p data-slot="compiler-download-notice" className="m-0 text-xs text-text-secondary">
          {downloadNotice}
        </p>
      ) : null}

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
        fitWidth={viewerState.fitMode === 'fit-width'}
        onDocumentLoaded={handleDocumentLoaded}
      />

      <p data-slot="pdf-print-guidance" className="m-0 text-xs text-text-muted">
        Printing tip: download the PDF and print from your PDF viewer — verify the printer paper
        size matches your resume (A4 or Letter) and set scale to 100%.
      </p>

      <p
        data-slot="pdf-print-guidance"
        className="m-0 text-xs text-text-muted"
      >
        Printing tip: download the PDF and print from your PDF viewer — verify the printer paper
        size matches your resume (A4 or Letter) and set scale to 100%.
      </p>

      {isFullscreen && lastSuccessfulArtifact ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen PDF preview"
          data-slot="pdf-fullscreen-overlay"
          className="fixed inset-0 z-50 flex flex-col bg-bg"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 shadow-sm sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsFullscreen(false)}>
                Exit full screen
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!exportAllowed}
                onClick={() => {
                  if (exportAllowed && onExportPdf) {
                    onExportPdf(lastSuccessfulArtifact);
                  }
                }}
              >
                Export PDF
              </Button>
            </div>
            <PdfViewerControls
              pageNumber={viewerState.pageNumber}
              numPages={viewerState.numPages}
              scale={viewerState.scale}
              fitMode={viewerState.fitMode}
              disabled={false}
              onChange={setViewerState}
            />
          </div>
          <div
            style={{ touchAction: 'pinch-zoom pan-x pan-y' }}
            className="flex-1 overflow-auto p-2 sm:p-4"
          >
            <PdfViewer
              pdfBytes={lastSuccessfulArtifact.pdf}
              pageNumber={viewerState.pageNumber}
              scale={Math.max(viewerState.scale, 1.25)}
              fitWidth={viewerState.fitMode === 'fit-width'}
              onDocumentLoaded={handleDocumentLoaded}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
