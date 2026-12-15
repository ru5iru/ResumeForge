import { describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes, loadPdfDocumentFromBytes } from './pdfViewerModel';

describe('loadPdfDocumentFromBytes offline chunk failure handling (RF-233)', () => {
  it('turns a failed dynamic import into a plain-language VIEWER_LOAD_FAILED result without raw fetch errors', async () => {
    const pdfBytes = createMinimalSamplePdfBytes('Offline Test');
    const result = await loadPdfDocumentFromBytes(pdfBytes, async () => {
      throw new TypeError(
        'Failed to fetch dynamically imported module: https://example.invalid/assets/pdf-123.js',
      );
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('VIEWER_LOAD_FAILED');
      expect(result.message).toMatch(/could not be loaded offline/i);
      expect(result.message).toMatch(/Retry/i);
      expect(result.message).not.toContain('Failed to fetch dynamically imported module');
    }
  });
});
