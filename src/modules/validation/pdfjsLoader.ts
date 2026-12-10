import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

/**
 * Loads `pdfjs-dist` and creates an isolated same-origin Vite `PDFWorker` for
 * each `getDocument` call in browser environments.
 *
 * Isolating one worker per document load prevents concurrent `PdfViewer` and
 * `extractPdfTextByPage` calls from terminating each other's shared worker on
 * `loadingTask.destroy()`, while working under strict CSP and offline mode.
 */
export async function loadPdfJsWithWorker() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker =
    typeof window !== 'undefined' && typeof Worker !== 'undefined'
      ? new pdfjs.PDFWorker({ port: new PdfWorker() as never })
      : undefined;
  return { pdfjs, worker };
}
