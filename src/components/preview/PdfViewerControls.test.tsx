import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PdfViewerControls } from './PdfViewerControls';
import {
  applyViewerControlKeyDown,
  clampPageNumber,
  clampZoomScale,
  computeFitWidthScale,
  DEFAULT_ZOOM_SCALE,
  formatZoomPercent,
  MAX_ZOOM_SCALE,
  MIN_ZOOM_SCALE,
  stepZoomScale,
  type ViewerControlState,
} from './viewerControlsModel';

describe('PdfViewerControls & viewerControlsModel (RF-107)', () => {
  it('enforces page number and zoom scale bounds including fit-width clamping', () => {
    expect(clampPageNumber(0, 3)).toBe(1);
    expect(clampPageNumber(-5, 3)).toBe(1);
    expect(clampPageNumber(4, 3)).toBe(3);
    expect(clampPageNumber(Number.NaN, 3)).toBe(1);

    expect(clampZoomScale(0.1)).toBe(MIN_ZOOM_SCALE);
    expect(clampZoomScale(9.9)).toBe(MAX_ZOOM_SCALE);
    expect(clampZoomScale(Number.NaN)).toBe(DEFAULT_ZOOM_SCALE);

    expect(stepZoomScale(MIN_ZOOM_SCALE, 'out')).toBe(MIN_ZOOM_SCALE);
    expect(stepZoomScale(MAX_ZOOM_SCALE, 'in')).toBe(MAX_ZOOM_SCALE);
    expect(stepZoomScale(1, 'in')).toBe(1.25);
    expect(stepZoomScale(1, 'out')).toBe(0.75);

    expect(computeFitWidthScale(644, 612)).toBe(1);
    expect(computeFitWidthScale(100, 612)).toBe(MIN_ZOOM_SCALE);
    expect(computeFitWidthScale(5000, 612)).toBe(MAX_ZOOM_SCALE);
    expect(computeFitWidthScale(0, 612)).toBe(DEFAULT_ZOOM_SCALE);
    expect(formatZoomPercent(1.25)).toBe('125%');
  });

  it('handles keyboard shortcuts for paging, zoom, and fit-width within bounds', () => {
    const start: ViewerControlState = {
      pageNumber: 1,
      numPages: 3,
      scale: 1,
      fitMode: 'custom',
    };

    expect(applyViewerControlKeyDown('ArrowLeft', start)?.pageNumber).toBe(1);
    expect(applyViewerControlKeyDown('ArrowRight', start)?.pageNumber).toBe(2);
    expect(applyViewerControlKeyDown('PageDown', start)?.pageNumber).toBe(2);
    expect(applyViewerControlKeyDown('End', start)?.pageNumber).toBe(3);
    expect(applyViewerControlKeyDown('Home', { ...start, pageNumber: 3 })?.pageNumber).toBe(1);
    expect(applyViewerControlKeyDown('PageUp', { ...start, pageNumber: 2 })?.pageNumber).toBe(1);

    const zoomedIn = applyViewerControlKeyDown('+', start);
    expect(zoomedIn?.scale).toBe(1.25);
    expect(zoomedIn?.fitMode).toBe('custom');

    const zoomedOut = applyViewerControlKeyDown('-', start);
    expect(zoomedOut?.scale).toBe(0.75);

    const fitWidth = applyViewerControlKeyDown('0', start, 950, 612);
    expect(fitWidth?.fitMode).toBe('fit-width');
    expect(fitWidth?.scale).toBe(1.5);

    expect(applyViewerControlKeyDown('x', start)).toBeNull();
  });

  it('renders accessible toolbar markup with disabled boundary controls', () => {
    const html = renderToStaticMarkup(
      <PdfViewerControls
        pageNumber={1}
        numPages={2}
        scale={MIN_ZOOM_SCALE}
        fitMode="fit-width"
        onChange={() => undefined}
      />,
    );

    expect(html).toContain('role="toolbar"');
    expect(html).toContain('aria-label="PDF preview controls"');
    expect(html).toContain('Page 1 of 2');
    expect(html).toContain('50%');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toMatch(
      /aria-label="Previous page"[^>]*disabled=""|disabled=""[^>]*aria-label="Previous page"/,
    );
    expect(html).toMatch(
      /aria-label="Zoom out"[^>]*disabled=""|disabled=""[^>]*aria-label="Zoom out"/,
    );
  });
});
