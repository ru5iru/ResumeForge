import { useState } from 'react';
import type {
  CompiledPreviewArtifact,
  CompilerDiagnostic,
  CompileTargetKey,
} from '../../modules/compiler';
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
  readonly lastSuccessfulArtifact: CompiledPreviewArtifact | null;
  readonly compileStatus: CompileUiStatus;
  readonly diagnostics?: readonly CompilerDiagnostic[];
  readonly errorMessage?: string | null;
  readonly onCompile: () => void;
  readonly onCancel: () => void;
  readonly onExportPdf?: (artifact: CompiledPreviewArtifact) => void;
}

export function PreviewCompilePane({
  expectedTarget,
  lastSuccessfulArtifact,
  compileStatus,
  diagnostics = [],
  errorMessage = null,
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

  const freshness = evaluatePreviewFreshness(lastSuccessfulArtifact, expectedTarget);
  const exportAllowed = canExportCompiledPdf(lastSuccessfulArtifact, expectedTarget, compileStatus);
  const statusLabel = getPreviewStatusLabel(compileStatus, freshness);
  const isCompiling = compileStatus === 'compiling';

  return (
    <section
      className="rf-preview-compile-pane"
      aria-label="PDF preview and compile controls"
      data-slot="preview-compile-pane"
      data-freshness={freshness}
    >
      <div className="rf-preview-compile-bar" data-slot="preview-compile-controls">
        <div className="rf-preview-compile-actions">
          <button
            type="button"
            className="rf-button rf-button-primary"
            disabled={isCompiling}
            onClick={onCompile}
          >
            Compile PDF
          </button>
          <button
            type="button"
            className="rf-button rf-button-secondary"
            disabled={!isCompiling}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="rf-button rf-button-secondary"
            disabled={!exportAllowed}
            title={
              exportAllowed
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
          </button>
        </div>

        <span
          className="rf-preview-compile-status"
          data-slot="preview-compile-status"
          aria-live="polite"
        >
          {statusLabel}
        </span>
      </div>

      {freshness === 'outdated' ? (
        <div
          className="rf-preview-outdated-banner"
          role="status"
          data-slot="outdated-preview-banner"
        >
          {OUTDATED_PREVIEW_BANNER_MESSAGE}
        </div>
      ) : null}

      {errorMessage || diagnostics.length > 0 ? (
        <div className="rf-compile-diagnostics" role="alert" data-slot="compile-diagnostics">
          {errorMessage ? <p className="rf-compile-error-summary">{errorMessage}</p> : null}
          {diagnostics.length > 0 ? (
            <ul className="rf-compile-diagnostics-list">
              {diagnostics.map((diag, idx) => (
                <li key={`${diag.severity}-${diag.line ?? 'none'}-${idx}`}>
                  <strong>{diag.severity.toUpperCase()}</strong>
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
        onDocumentLoaded={(numPages) =>
          setViewerState((prev) => ({
            ...prev,
            numPages,
            pageNumber: Math.min(prev.pageNumber, Math.max(1, numPages)),
          }))
        }
      />
    </section>
  );
}
