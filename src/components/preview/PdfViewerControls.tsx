import type { KeyboardEvent } from 'react';
import {
  applyViewerControlKeyDown,
  clampPageNumber,
  clampZoomScale,
  formatZoomPercent,
  MAX_ZOOM_SCALE,
  MIN_ZOOM_SCALE,
  stepZoomScale,
  type ViewerControlState,
  type ViewerFitMode,
} from './viewerControlsModel';

export interface PdfViewerControlsProps {
  readonly pageNumber: number;
  readonly numPages: number;
  readonly scale: number;
  readonly fitMode: ViewerFitMode;
  readonly disabled?: boolean;
  readonly containerWidthPx?: number;
  readonly pageWidthPt?: number;
  readonly onChange: (next: ViewerControlState) => void;
  readonly onFitWidth?: () => void;
}

export function PdfViewerControls({
  pageNumber,
  numPages,
  scale,
  fitMode,
  disabled = false,
  containerWidthPx,
  pageWidthPt,
  onChange,
  onFitWidth,
}: PdfViewerControlsProps) {
  const safeTotal = Math.max(1, Math.floor(numPages || 1));
  const safePage = clampPageNumber(pageNumber, safeTotal);
  const safeScale = clampZoomScale(scale);

  const canPrev = !disabled && safePage > 1;
  const canNext = !disabled && safePage < safeTotal;
  const canZoomOut = !disabled && safeScale > MIN_ZOOM_SCALE;
  const canZoomIn = !disabled && safeScale < MAX_ZOOM_SCALE;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    const next = applyViewerControlKeyDown(
      event.key,
      {
        pageNumber: safePage,
        numPages: safeTotal,
        scale: safeScale,
        fitMode,
      },
      containerWidthPx,
      pageWidthPt,
    );
    if (next) {
      event.preventDefault();
      if (event.key === '0' && onFitWidth) {
        onFitWidth();
      } else {
        onChange(next);
      }
    }
  };

  return (
    <div
      className="rf-pdf-controls"
      role="toolbar"
      aria-label="PDF preview controls"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-slot="pdf-viewer-controls"
    >
      <div className="rf-pdf-controls-group">
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={!canPrev}
          aria-label="Previous page"
          onClick={() =>
            onChange({
              pageNumber: clampPageNumber(safePage - 1, safeTotal),
              numPages: safeTotal,
              scale: safeScale,
              fitMode,
            })
          }
        >
          Prev
        </button>
        <span className="rf-pdf-page-status" aria-live="polite">
          Page {safePage} of {safeTotal}
        </span>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={!canNext}
          aria-label="Next page"
          onClick={() =>
            onChange({
              pageNumber: clampPageNumber(safePage + 1, safeTotal),
              numPages: safeTotal,
              scale: safeScale,
              fitMode,
            })
          }
        >
          Next
        </button>
      </div>

      <div className="rf-pdf-controls-group">
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={!canZoomOut}
          aria-label="Zoom out"
          onClick={() =>
            onChange({
              pageNumber: safePage,
              numPages: safeTotal,
              scale: stepZoomScale(safeScale, 'out'),
              fitMode: 'custom',
            })
          }
        >
          −
        </button>
        <span className="rf-pdf-zoom-status" aria-label="Current zoom level">
          {formatZoomPercent(safeScale)}
        </span>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={!canZoomIn}
          aria-label="Zoom in"
          onClick={() =>
            onChange({
              pageNumber: safePage,
              numPages: safeTotal,
              scale: stepZoomScale(safeScale, 'in'),
              fitMode: 'custom',
            })
          }
        >
          +
        </button>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          disabled={disabled}
          aria-pressed={fitMode === 'fit-width'}
          onClick={() => {
            if (onFitWidth) {
              onFitWidth();
            } else {
              const next = applyViewerControlKeyDown(
                '0',
                {
                  pageNumber: safePage,
                  numPages: safeTotal,
                  scale: safeScale,
                  fitMode,
                },
                containerWidthPx,
                pageWidthPt,
              );
              if (next) {
                onChange(next);
              }
            }
          }}
        >
          Fit width
        </button>
      </div>
    </div>
  );
}
