import { isChunkLoadFailure } from '../../app/chunkLoadFailure';
import { hasValidPdfHeader } from '../../modules/compiler';
import { loadPdfJsWithWorker } from '../../modules/validation/pdfjsLoader';

export interface LoadedPdfPage {
  readonly pageNumber: number;
  readonly width: number;
  readonly height: number;
  readonly textItems: readonly string[];
  renderToCanvas(canvas: HTMLCanvasElement, scale: number): Promise<void>;
}

export interface LoadedPdfHandle {
  readonly numPages: number;
  getPage(pageNumber: number): Promise<LoadedPdfPage>;
  destroy(): Promise<void>;
}

export type PdfLoadErrorCode = 'EMPTY_PDF' | 'MALFORMED_PDF' | 'VIEWER_LOAD_FAILED';

export type PdfLoadResult =
  | { readonly ok: true; readonly pdf: LoadedPdfHandle }
  | { readonly ok: false; readonly code: PdfLoadErrorCode; readonly message: string };

interface PdfJsTextItemLike {
  readonly str?: string;
}

/**
 * Loads a PDF strictly from in-memory `Uint8Array` bytes via PDF.js with external
 * resource fetching, eval, and auto-fetch disabled. Fails closed on malformed PDFs.
 */
export async function loadPdfDocumentFromBytes(
  pdfBytes: Uint8Array,
  loader: typeof loadPdfJsWithWorker = loadPdfJsWithWorker,
): Promise<PdfLoadResult> {
  if (pdfBytes.byteLength === 0) {
    return {
      ok: false,
      code: 'EMPTY_PDF',
      message: 'No PDF bytes available to render.',
    };
  }

  if (!hasValidPdfHeader(pdfBytes)) {
    return {
      ok: false,
      code: 'MALFORMED_PDF',
      message: 'Malformed PDF data: missing %PDF- header.',
    };
  }

  try {
    const { pdfjs, worker } = await loader();
    const loadingTask = pdfjs.getDocument({
      data: pdfBytes.slice(),
      ...(worker ? { worker } : {}),
      disableAutoFetch: true,
      disableStream: true,
      useSystemFonts: false,
      stopAtErrors: true,
    });

    const doc = await loadingTask.promise;

    const handle: LoadedPdfHandle = {
      numPages: doc.numPages,
      async getPage(pageNumber: number): Promise<LoadedPdfPage> {
        const clamped = Math.max(1, Math.min(doc.numPages, Math.floor(pageNumber)));
        const page = await doc.getPage(clamped);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        const textItems = (textContent.items as readonly PdfJsTextItemLike[])
          .map((item) => (typeof item.str === 'string' ? item.str : ''))
          .filter((str) => str.length > 0);

        return {
          pageNumber: clamped,
          width: viewport.width,
          height: viewport.height,
          textItems,
          async renderToCanvas(canvas: HTMLCanvasElement, scale: number): Promise<void> {
            const scaledViewport = page.getViewport({ scale });
            canvas.width = Math.max(1, Math.floor(scaledViewport.width));
            canvas.height = Math.max(1, Math.floor(scaledViewport.height));
            const context = canvas.getContext('2d');
            if (!context) {
              return;
            }
            const renderTask = page.render({
              canvasContext: context,
              canvas,
              viewport: scaledViewport,
            });
            await renderTask.promise;
          },
        };
      },
      async destroy(): Promise<void> {
        await loadingTask.destroy();
      },
    };

    return { ok: true, pdf: handle };
  } catch (err) {
    if (isChunkLoadFailure(err)) {
      return {
        ok: false,
        code: 'VIEWER_LOAD_FAILED',
        message:
          'The PDF viewer could not be loaded offline. Reconnect once so your browser can cache it, then click Retry. You can still export your compiled PDF.',
      };
    }
    return {
      ok: false,
      code: 'MALFORMED_PDF',
      message: `Unable to render PDF document: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Generates a real, self-contained single-page PDF 1.4 document for offline viewer
 * and text-extraction tests (zero external fonts or network resources).
 */
export function createMinimalSamplePdfBytes(text = 'ResumeForge Sample PDF'): Uint8Array {
  const lines = text.split('\n');
  const textOps = lines
    .map((line, index) => {
      const safeLine = line.replace(/[()\\]/g, (ch) => `\\${ch}`);
      return index === 0 ? `72 720 Td\n(${safeLine}) Tj` : `0 -18 Td\n(${safeLine}) Tj`;
    })
    .join('\n');
  const streamContent = `BT\n/F1 11 Tf\n${textOps}\nET\n`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(body.length);
    body += obj;
  }

  const xrefOffset = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(body);
}
