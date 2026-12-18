import { isChunkLoadFailure } from '../../app/chunkLoadFailure';
import { hasValidPdfHeader } from '../compiler';
import { loadPdfJsWithWorker } from './pdfjsLoader';

export interface ExtractedTextItem {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly hasEOL: boolean;
}

export interface ExtractedPdfPage {
  readonly pageNumber: number;
  readonly width: number;
  readonly height: number;
  readonly items: readonly ExtractedTextItem[];
  readonly text: string;
}

export interface ExtractedPdfText {
  readonly pageCount: number;
  readonly pages: readonly ExtractedPdfPage[];
  readonly fullText: string;
  readonly totalNonWhitespaceChars: number;
}

export type PdfTextExtractionErrorCode =
  'EMPTY_PDF' | 'MALFORMED_PDF' | 'NO_EXTRACTABLE_TEXT' | 'INSPECTOR_LOAD_FAILED';

export type PdfTextExtractionResult =
  | { readonly ok: true; readonly extracted: ExtractedPdfText }
  | { readonly ok: false; readonly code: PdfTextExtractionErrorCode; readonly message: string };

interface PdfJsRawTextItem {
  readonly str?: string;
  readonly transform?: readonly number[];
  readonly width?: number;
  readonly height?: number;
  readonly hasEOL?: boolean;
}

/**
 * Extracts text and bounding-box geometry page-by-page from an in-memory PDF
 * using PDF.js with zero external network fetching. Fails with `NO_EXTRACTABLE_TEXT`
 * when a PDF is empty or image-only (contains no non-whitespace text characters).
 */
export async function extractPdfTextByPage(pdfBytes: Uint8Array): Promise<PdfTextExtractionResult> {
  if (pdfBytes.byteLength === 0) {
    return {
      ok: false,
      code: 'EMPTY_PDF',
      message: 'Cannot extract text: PDF byte buffer is empty.',
    };
  }

  if (!hasValidPdfHeader(pdfBytes)) {
    return {
      ok: false,
      code: 'MALFORMED_PDF',
      message: 'Cannot extract text: input does not start with a valid %PDF- header.',
    };
  }

  let loadingTask: { promise: Promise<unknown>; destroy: () => Promise<void> } | null = null;

  try {
    const { pdfjs, worker } = await loadPdfJsWithWorker();
    const task = pdfjs.getDocument({
      data: pdfBytes.slice(),
      ...(worker ? { worker } : {}),
      disableAutoFetch: true,
      disableStream: true,
      useSystemFonts: false,
      stopAtErrors: true,
    });
    loadingTask = task;

    const doc = await task.promise;
    const pages: ExtractedPdfPage[] = [];
    let totalNonWhitespaceChars = 0;

    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const items: ExtractedTextItem[] = [];
      const lineChunks: string[] = [];

      for (const raw of textContent.items as readonly PdfJsRawTextItem[]) {
        if (typeof raw.str !== 'string') {
          continue;
        }
        const transform = Array.isArray(raw.transform) ? raw.transform : [];
        const x =
          typeof transform[4] === 'number' && Number.isFinite(transform[4]) ? transform[4] : 0;
        const y =
          typeof transform[5] === 'number' && Number.isFinite(transform[5]) ? transform[5] : 0;
        const width = typeof raw.width === 'number' && Number.isFinite(raw.width) ? raw.width : 0;
        const height =
          typeof raw.height === 'number' && Number.isFinite(raw.height) ? raw.height : 0;
        const hasEOL = raw.hasEOL === true;

        if (raw.str.length > 0 || hasEOL) {
          items.push({
            text: raw.str,
            x,
            y,
            width,
            height,
            hasEOL,
          });
        }

        if (raw.str.length > 0) {
          lineChunks.push(raw.str);
        }
        if (hasEOL) {
          lineChunks.push('\n');
        }
      }

      const pageText = lineChunks.join('').trim();
      totalNonWhitespaceChars += pageText.replace(/\s+/g, '').length;

      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        items,
        text: pageText,
      });
    }

    if (totalNonWhitespaceChars === 0) {
      return {
        ok: false,
        code: 'NO_EXTRACTABLE_TEXT',
        message: 'PDF contains no extractable text (empty or image-only PDF).',
      };
    }

    const fullText = pages
      .map((p) => p.text)
      .filter((t) => t.length > 0)
      .join('\n\n');

    return {
      ok: true,
      extracted: {
        pageCount: pages.length,
        pages,
        fullText,
        totalNonWhitespaceChars,
      },
    };
  } catch (err) {
    if (isChunkLoadFailure(err)) {
      return {
        ok: false,
        code: 'INSPECTOR_LOAD_FAILED',
        message:
          'The PDF text inspector did not download, so this PDF was not checked. Your PDF is not the problem. Check your connection and try again.',
      };
    }
    return {
      ok: false,
      code: 'MALFORMED_PDF',
      message: `PDF text extraction failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    if (loadingTask) {
      await loadingTask.destroy();
    }
  }
}

/**
 * Generates a syntactically valid 1-page PDF 1.4 containing only vector graphics
 * (zero text operators) for testing empty / image-only PDF failure handling.
 */
export function createImageOnlySamplePdfBytes(): Uint8Array {
  const stream = '0.9 g 50 50 200 100 re f\n';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n',
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
