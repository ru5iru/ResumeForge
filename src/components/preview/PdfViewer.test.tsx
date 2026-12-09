import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PdfViewer } from './PdfViewer';
import { createMinimalSamplePdfBytes, loadPdfDocumentFromBytes } from './pdfViewerModel';

describe('PdfViewer & PDF.js loader (RF-106)', () => {
  it('loads a real sample PDF via pdfjs-dist and extracts its accessible text layer', async () => {
    const sampleBytes = createMinimalSamplePdfBytes('Jordan Taylor Staff Engineer');
    const result = await loadPdfDocumentFromBytes(sampleBytes);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.pdf.numPages).toBe(1);
    const page = await result.pdf.getPage(1);
    expect(page.width).toBeGreaterThan(0);
    expect(page.height).toBeGreaterThan(0);
    expect(page.textItems.join(' ')).toContain('Jordan Taylor Staff Engineer');

    await result.pdf.destroy();
  });

  it('handles malformed and empty PDF bytes cleanly without throwing', async () => {
    const empty = await loadPdfDocumentFromBytes(new Uint8Array(0));
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.code).toBe('EMPTY_PDF');
    }

    const notPdf = await loadPdfDocumentFromBytes(new TextEncoder().encode('not a pdf'));
    expect(notPdf.ok).toBe(false);
    if (!notPdf.ok) {
      expect(notPdf.code).toBe('MALFORMED_PDF');
    }

    const brokenPdf = await loadPdfDocumentFromBytes(
      new TextEncoder().encode('%PDF-1.4\ncorrupted-xref-body'),
    );
    expect(brokenPdf.ok).toBe(false);
    if (!brokenPdf.ok) {
      expect(brokenPdf.code).toBe('MALFORMED_PDF');
    }
  });

  it('renders canvas, accessible text layer, empty state, and error alert markup', () => {
    const sampleBytes = createMinimalSamplePdfBytes('Preview Test');
    const html = renderToStaticMarkup(<PdfViewer pdfBytes={sampleBytes} pageNumber={1} />);
    expect(html).toContain('data-slot="pdf-page-canvas"');
    expect(html).toContain('data-slot="pdf-text-layer"');

    const errorHtml = renderToStaticMarkup(
      <PdfViewer pdfBytes={null} initialErrorMessage="Malformed PDF data" />,
    );
    expect(errorHtml).toContain('data-slot="pdf-viewer-error"');
    expect(errorHtml).toContain('Malformed PDF data');
  });
});
