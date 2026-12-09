export const MIN_ZOOM_SCALE = 0.5;
export const MAX_ZOOM_SCALE = 2.5;
export const ZOOM_STEP = 0.25;
export const DEFAULT_ZOOM_SCALE = 1;
export const DEFAULT_PAGE_WIDTH_PT = 612;
export const FIT_WIDTH_HORIZONTAL_PADDING_PX = 32;

export type ViewerFitMode = 'custom' | 'fit-width';

export interface ViewerControlState {
  readonly pageNumber: number;
  readonly numPages: number;
  readonly scale: number;
  readonly fitMode: ViewerFitMode;
}

export function clampPageNumber(pageNumber: number, numPages: number): number {
  const safeTotal = Number.isFinite(numPages) && numPages >= 1 ? Math.floor(numPages) : 1;
  if (!Number.isFinite(pageNumber)) {
    return 1;
  }
  return Math.max(1, Math.min(safeTotal, Math.floor(pageNumber)));
}

export function clampZoomScale(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) {
    return DEFAULT_ZOOM_SCALE;
  }
  const clamped = Math.max(MIN_ZOOM_SCALE, Math.min(MAX_ZOOM_SCALE, scale));
  return Math.round(clamped * 100) / 100;
}

export function stepZoomScale(currentScale: number, direction: 'in' | 'out'): number {
  const base = clampZoomScale(currentScale);
  const delta = direction === 'in' ? ZOOM_STEP : -ZOOM_STEP;
  return clampZoomScale(base + delta);
}

export function computeFitWidthScale(
  containerWidthPx: number,
  pageWidthPt: number = DEFAULT_PAGE_WIDTH_PT,
): number {
  if (!Number.isFinite(containerWidthPx) || containerWidthPx <= FIT_WIDTH_HORIZONTAL_PADDING_PX) {
    return DEFAULT_ZOOM_SCALE;
  }
  if (!Number.isFinite(pageWidthPt) || pageWidthPt <= 0) {
    return DEFAULT_ZOOM_SCALE;
  }
  const availablePx = containerWidthPx - FIT_WIDTH_HORIZONTAL_PADDING_PX;
  return clampZoomScale(availablePx / pageWidthPt);
}

export function formatZoomPercent(scale: number): string {
  return `${Math.round(clampZoomScale(scale) * 100)}%`;
}

export function applyViewerControlKeyDown(
  key: string,
  state: ViewerControlState,
  containerWidthPx?: number,
  pageWidthPt: number = DEFAULT_PAGE_WIDTH_PT,
): ViewerControlState | null {
  const numPages = Math.max(1, Math.floor(state.numPages || 1));
  const currentPage = clampPageNumber(state.pageNumber, numPages);
  const currentScale = clampZoomScale(state.scale);

  switch (key) {
    case 'ArrowLeft':
    case 'PageUp':
      return {
        ...state,
        numPages,
        pageNumber: clampPageNumber(currentPage - 1, numPages),
      };
    case 'ArrowRight':
    case 'PageDown':
      return {
        ...state,
        numPages,
        pageNumber: clampPageNumber(currentPage + 1, numPages),
      };
    case 'Home':
      return {
        ...state,
        numPages,
        pageNumber: 1,
      };
    case 'End':
      return {
        ...state,
        numPages,
        pageNumber: numPages,
      };
    case '+':
    case '=':
      return {
        ...state,
        numPages,
        pageNumber: currentPage,
        scale: stepZoomScale(currentScale, 'in'),
        fitMode: 'custom',
      };
    case '-':
    case '_':
      return {
        ...state,
        numPages,
        pageNumber: currentPage,
        scale: stepZoomScale(currentScale, 'out'),
        fitMode: 'custom',
      };
    case '0':
      return {
        ...state,
        numPages,
        pageNumber: currentPage,
        scale:
          containerWidthPx !== undefined
            ? computeFitWidthScale(containerWidthPx, pageWidthPt)
            : DEFAULT_ZOOM_SCALE,
        fitMode: 'fit-width',
      };
    default:
      return null;
  }
}
