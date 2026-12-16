import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui';
import { loadPdfDocumentFromBytes, type LoadedPdfHandle } from './pdfViewerModel';

export interface PdfViewerProps {
  readonly pdfBytes: Uint8Array | null;
  readonly pageNumber?: number;
  readonly scale?: number;
  readonly fitWidth?: boolean;
  readonly initialErrorMessage?: string | null;
  readonly onDocumentLoaded?: (numPages: number) => void;
}

export function PdfViewer({
  pdfBytes,
  pageNumber = 1,
  scale = 1,
  fitWidth = false,
  initialErrorMessage = null,
  onDocumentLoaded,
}: PdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDocumentLoadedRef = useRef(onDocumentLoaded);
  const [renderError, setRenderError] = useState<string | null>(initialErrorMessage);
  const [retryCount, setRetryCount] = useState(0);
  const [textItems, setTextItems] = useState<readonly string[]>([]);
  const [numPages, setNumPages] = useState<number>(0);
  const [canvasRendered, setCanvasRendered] = useState<boolean>(false);
  const [renderedScale, setRenderedScale] = useState<number>(0);

  useEffect(() => {
    onDocumentLoadedRef.current = onDocumentLoaded;
  }, [onDocumentLoaded]);

  useEffect(() => {
    if (!pdfBytes) {
      return;
    }

    let cancelled = false;
    let activeHandle: LoadedPdfHandle | null = null;

    void loadPdfDocumentFromBytes(pdfBytes).then(async (result) => {
      if (cancelled) {
        if (result.ok) {
          void result.pdf.destroy();
        }
        return;
      }

      if (!result.ok) {
        setRenderError(result.message);
        setTextItems([]);
        setNumPages(0);
        setCanvasRendered(false);
        return;
      }

      activeHandle = result.pdf;
      setRenderError(null);
      setNumPages(result.pdf.numPages);
      onDocumentLoadedRef.current?.(result.pdf.numPages);

      try {
        const page = await result.pdf.getPage(pageNumber);
        if (cancelled) return;
        setTextItems(page.textItems);
        if (canvasRef.current) {
          await page.renderToCanvas(canvasRef.current, scale);
          if (!cancelled) {
            setCanvasRendered(true);
            setRenderedScale(scale);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setCanvasRendered(false);
          setRenderError(
            `Unable to render PDF page ${pageNumber}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    });

    return () => {
      cancelled = true;
      if (activeHandle) {
        void activeHandle.destroy();
      }
    };
  }, [pdfBytes, pageNumber, scale, retryCount]);

  if (renderError) {
    return (
      <div
        role="alert"
        data-slot="pdf-viewer-error"
        className="flex flex-col items-start gap-3 rounded-sm border border-danger/40 bg-danger-bg p-4 text-xs text-danger"
      >
        <p className="m-0">{renderError}</p>
        {pdfBytes ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setRenderError(null);
              setRetryCount((count) => count + 1);
            }}
          >
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  if (!pdfBytes) {
    return (
      <div
        data-slot="pdf-viewer-empty"
        className="rounded-sm border border-dashed border-border-strong bg-surface-muted/60 px-6 py-8 text-center text-xs text-text-secondary"
      >
        Compile your resume locally to preview the rendered PDF page and accessible text layer.
      </div>
    );
  }

  return (
    <div data-slot="pdf-viewer" className="flex flex-col gap-4">
      {/* Rendered PDF sheet resting on calm drafting mat with native pinch-zoom support */}
      <div
        style={{ touchAction: 'pinch-zoom pan-x pan-y' }}
        className="overflow-auto rounded-sm border border-border bg-surface-muted p-1.5 sm:p-4"
      >
        <canvas
          ref={canvasRef}
          data-slot="pdf-page-canvas"
          data-rendered={canvasRendered ? 'true' : 'false'}
          data-rendered-scale={String(renderedScale)}
          aria-label={`Resume PDF page ${pageNumber}${numPages > 0 ? ` of ${numPages}` : ''}`}
          className={
            fitWidth
              ? 'mx-auto block h-auto w-full bg-white shadow-md'
              : 'mx-auto block max-w-full bg-white shadow-md'
          }
        />
      </div>
      <div
        data-slot="pdf-text-layer"
        aria-label={`Extracted text layer for page ${pageNumber}`}
        className="rounded-sm border border-border bg-surface-muted/60 p-3 text-xs text-text"
      >
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <p className="m-0 font-medium text-text-secondary">Accessible text layer</p>
          <span className="rf-folio">p. {pageNumber}</span>
        </div>
        <p className="m-0 whitespace-pre-wrap break-words text-text-secondary">
          {textItems.length > 0 ? textItems.join(' ') : 'No text extracted on this page yet.'}
        </p>
      </div>
    </div>
  );
}
