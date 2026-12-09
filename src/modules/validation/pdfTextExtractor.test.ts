import { describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { createImageOnlySamplePdfBytes, extractPdfTextByPage } from './pdfTextExtractor';

describe('pdfTextExtractor (RF-116)', () => {
  it('extracts page-by-page text and geometry from a real PDF via PDF.js', async () => {
    const samplePdf = createMinimalSamplePdfBytes('Ada Lovelace Experience');
    const result = await extractPdfTextByPage(samplePdf);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.extracted.pageCount).toBe(1);
    expect(result.extracted.pages).toHaveLength(1);
    expect(result.extracted.pages[0]?.pageNumber).toBe(1);
    expect(result.extracted.pages[0]?.width).toBeGreaterThan(0);
    expect(result.extracted.pages[0]?.height).toBeGreaterThan(0);
    expect(result.extracted.pages[0]?.items.length).toBeGreaterThan(0);
    expect(result.extracted.pages[0]?.text).toContain('Ada Lovelace Experience');
    expect(result.extracted.fullText).toContain('Ada Lovelace Experience');
    expect(result.extracted.totalNonWhitespaceChars).toBeGreaterThan(0);
  });

  it('fails with NO_EXTRACTABLE_TEXT on an image-only / empty-text PDF and handles malformed inputs', async () => {
    const imageOnly = await extractPdfTextByPage(createImageOnlySamplePdfBytes());
    expect(imageOnly.ok).toBe(false);
    if (!imageOnly.ok) {
      expect(imageOnly.code).toBe('NO_EXTRACTABLE_TEXT');
    }

    const empty = await extractPdfTextByPage(new Uint8Array());
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.code).toBe('EMPTY_PDF');
    }

    const malformed = await extractPdfTextByPage(new TextEncoder().encode('NOT_A_PDF'));
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.code).toBe('MALFORMED_PDF');
    }
  });
});
