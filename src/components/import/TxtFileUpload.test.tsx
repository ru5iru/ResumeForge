import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  decodeTxtBytes,
  MAX_TXT_FILE_BYTES,
  readLocalTxtFile,
  TxtFileUpload,
  type ReadableLocalFile,
} from './index';

function makeLocalFile(
  name: string,
  bytes: Uint8Array,
  type = 'text/plain',
  reportedSize?: number,
): ReadableLocalFile {
  return {
    name,
    size: reportedSize ?? bytes.byteLength,
    type,
    async arrayBuffer() {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      return copy.buffer;
    },
  };
}

describe('readLocalTxtFile, decodeTxtBytes, and TxtFileUpload', () => {
  it('accepts UTF-8 plain text and UTF-8 with BOM while preserving Unicode content', async () => {
    const text = 'Name: Renée Example\r\nSkills: TypeScript, LaTeX';
    const utf8Bytes = new TextEncoder().encode(text);

    const plainResult = await readLocalTxtFile(makeLocalFile('resume.txt', utf8Bytes));
    expect(plainResult).toEqual({
      ok: true,
      filename: 'resume.txt',
      text,
      byteLength: utf8Bytes.byteLength,
      hadUtf8Bom: false,
    });

    const bomBytes = new Uint8Array(3 + utf8Bytes.byteLength);
    bomBytes.set([0xef, 0xbb, 0xbf], 0);
    bomBytes.set(utf8Bytes, 3);

    const bomResult = await readLocalTxtFile(makeLocalFile('resume-bom.txt', bomBytes));
    expect(bomResult).toEqual({
      ok: true,
      filename: 'resume-bom.txt',
      text,
      byteLength: bomBytes.byteLength,
      hadUtf8Bom: true,
    });
  });

  it('rejects unsupported file types, binary payloads, invalid UTF-8, and oversized files', async () => {
    // Unsupported extension & MIME: PDF
    const pdfExt = await readLocalTxtFile(
      makeLocalFile('cv.pdf', new TextEncoder().encode('%PDF-1.7'), 'application/pdf'),
    );
    expect(pdfExt.ok).toBe(false);
    if (!pdfExt.ok) {
      expect(pdfExt.reason).toBe('unsupported_type');
      expect(pdfExt.message).toContain('PDF');
      expect(pdfExt.message).toContain('copy');
      expect(pdfExt.message).toContain('paste');
      expect(pdfExt.message).not.toMatch(/UTF-8|BOM/i);
    }

    // Unsupported extension & MIME: Word (.docx)
    const docxExt = await readLocalTxtFile(
      makeLocalFile(
        'resume.docx',
        new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ),
    );
    expect(docxExt.ok).toBe(false);
    if (!docxExt.ok) {
      expect(docxExt.reason).toBe('unsupported_type');
      expect(docxExt.message).toContain('Word');
      expect(docxExt.message).toContain('copy');
      expect(docxExt.message).toContain('paste');
      expect(docxExt.message).not.toMatch(/UTF-8|BOM/i);
    }

    // Binary PDF disguised with .txt extension
    const disguisedPdf = decodeTxtBytes(new TextEncoder().encode('%PDF-1.7\n1 0 obj'), 'fake.txt');
    expect(disguisedPdf.ok).toBe(false);
    if (!disguisedPdf.ok) expect(disguisedPdf.reason).toBe('binary_or_invalid_utf8');

    // NUL byte binary file
    const nulBinary = decodeTxtBytes(new Uint8Array([0x41, 0x00, 0x42]), 'binary.txt');
    expect(nulBinary.ok).toBe(false);
    if (!nulBinary.ok) expect(nulBinary.reason).toBe('binary_or_invalid_utf8');

    // Invalid UTF-8 byte sequence
    const invalidUtf8 = decodeTxtBytes(new Uint8Array([0xc3, 0x28]), 'latin1.txt');
    expect(invalidUtf8.ok).toBe(false);
    if (!invalidUtf8.ok) expect(invalidUtf8.reason).toBe('binary_or_invalid_utf8');

    // Oversized file rejected before reading arrayBuffer
    const arrayBufferSpy = vi.fn();
    const oversized = await readLocalTxtFile({
      name: 'huge.txt',
      size: MAX_TXT_FILE_BYTES + 1,
      type: 'text/plain',
      arrayBuffer: arrayBufferSpy,
    });
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.reason).toBe('too_large');
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it('renders accessible file picker, status message, and error alert', () => {
    const html = renderToStaticMarkup(
      <TxtFileUpload
        loadedFilename="resume.txt"
        errorMessage="File is too large."
        onLoaded={vi.fn()}
        onError={vi.fn()}
      />,
    );
    expect(html).toContain('Upload a plain-text (.txt) file');
    expect(html).toContain('Have a PDF or Word resume?');
    expect(html).not.toMatch(/UTF-8|BOM/i);
    expect(html).toContain('Download sample .txt');
    expect(html).toContain('type="button"');
    expect(html).toContain('accept=".txt,text/plain"');
    expect(html).toContain('role="status"');
    expect(html).toContain('Loaded local file: resume.txt');
    expect(html).toContain('role="alert"');
    expect(html).toContain('File is too large.');

    const disabledHtml = renderToStaticMarkup(
      <TxtFileUpload disabled onLoaded={vi.fn()} onError={vi.fn()} />,
    );
    expect(disabledHtml).toContain('disabled=""');
  });
});
