import type { KeyboardEvent } from 'react';
import { Button, ChevronLeftIcon, ChevronRightIcon, MinusIcon, PlusIcon } from '../ui';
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
      role="toolbar"
      aria-label="PDF preview controls"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-slot="pdf-viewer-controls"
      className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-surface-muted/60 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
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
          <ChevronLeftIcon size={16} />
          <span>Previous</span>
        </Button>
        <span className="rf-folio px-1" aria-live="polite">
          Page {safePage} of {safeTotal}
        </span>
        <Button
          variant="secondary"
          size="sm"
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
          <span>Next</span>
          <ChevronRightIcon size={16} />
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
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
          <MinusIcon size={16} />
        </Button>
        <span className="rf-folio min-w-12 text-center" aria-label="Current zoom level">
          {formatZoomPercent(safeScale)}
        </span>
        <Button
          variant="secondary"
          size="sm"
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
          <PlusIcon size={16} />
        </Button>
        <Button
          variant={fitMode === 'fit-width' ? 'primary' : 'secondary'}
          size="sm"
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
          <span>Fit width</span>
          <kbd className="rf-kbd hidden sm:inline-flex">0</kbd>
        </Button>
      </div>
    </div>
  );
}
