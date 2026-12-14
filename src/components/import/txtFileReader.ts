import { MAX_RAW_RESUME_TEXT_LENGTH } from './rawTextInput';

export const MAX_TXT_FILE_BYTES = 512 * 1024; // 512 KiB

export type TxtReadErrorReason =
  'unsupported_type' | 'too_large' | 'binary_or_invalid_utf8' | 'empty' | 'too_long';

export type TxtReadResult =
  | {
      readonly ok: true;
      readonly filename: string;
      readonly text: string;
      readonly byteLength: number;
      readonly hadUtf8Bom: boolean;
    }
  | {
      readonly ok: false;
      readonly reason: TxtReadErrorReason;
      readonly message: string;
    };

export interface ReadableLocalFile {
  readonly name: string;
  readonly size: number;
  readonly type?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

// Disallow C0 control chars except \t (0x09), \n (0x0a), \r (0x0d)
const DISALLOWED_BINARY_CONTROL_PATTERN = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/; // eslint-disable-line no-control-regex

function hasBinarySignature(bytes: Uint8Array): boolean {
  // PDF: %PDF-
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return true;
  }
  // ZIP / DOCX / ODT: PK\x03\x04
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return true;
  }
  // UTF-16 LE/BE BOM
  if (
    bytes.length >= 2 &&
    ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))
  ) {
    return true;
  }
  // Any NUL byte indicates binary content
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0x00) {
      return true;
    }
  }
  return false;
}

export function decodeTxtBytes(
  bytes: Uint8Array,
  filename: string,
  maxBytes: number = MAX_TXT_FILE_BYTES,
  maxChars: number = MAX_RAW_RESUME_TEXT_LENGTH,
): TxtReadResult {
  if (bytes.byteLength > maxBytes) {
    return {
      ok: false,
      reason: 'too_large',
      message: `File "${filename}" exceeds the ${Math.round(maxBytes / 1024)} KiB limit.`,
    };
  }

  if (bytes.byteLength === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: `File "${filename}" is empty.`,
    };
  }

  const hadUtf8Bom =
    bytes.byteLength >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const payload = hadUtf8Bom ? bytes.subarray(3) : bytes;

  if (hasBinarySignature(payload)) {
    return {
      ok: false,
      reason: 'binary_or_invalid_utf8',
      message: `"${filename}" appears to be a PDF, Word, or other non-text file rather than a plain-text (.txt) file. Open it in its usual app, select all text (Ctrl+A or Cmd+A), copy it, and paste it into the box below.`,
    };
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(payload);
  } catch {
    return {
      ok: false,
      reason: 'binary_or_invalid_utf8',
      message: `"${filename}" could not be read as plain text. Open it, select all text (Ctrl+A or Cmd+A), copy it, and paste it into the box below.`,
    };
  }

  if (DISALLOWED_BINARY_CONTROL_PATTERN.test(decoded)) {
    return {
      ok: false,
      reason: 'binary_or_invalid_utf8',
      message: `"${filename}" could not be read as plain text. Open it, select all text (Ctrl+A or Cmd+A), copy it, and paste it into the box below.`,
    };
  }

  if (decoded.trim().length === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: `File "${filename}" contains only whitespace.`,
    };
  }

  if (decoded.length > maxChars) {
    return {
      ok: false,
      reason: 'too_long',
      message: `File "${filename}" exceeds the ${maxChars.toLocaleString('en-US')}-character limit.`,
    };
  }

  return {
    ok: true,
    filename,
    text: decoded,
    byteLength: bytes.byteLength,
    hadUtf8Bom,
  };
}

function isAllowedTxtFile(filename: string, mimeType?: string): boolean {
  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith('.txt')) {
    return true;
  }
  if (mimeType && mimeType.toLowerCase() === 'text/plain') {
    return true;
  }
  return false;
}

function buildUnsupportedFileMessage(filename: string, mimeType?: string): string {
  const lowerName = filename.toLowerCase();
  const lowerMime = mimeType?.toLowerCase() ?? '';
  if (lowerName.endsWith('.pdf') || lowerMime === 'application/pdf') {
    return `"${filename}" is a PDF, not a plain-text (.txt) file. Open the PDF, select all text (Ctrl+A or Cmd+A), copy it, and paste it into the box below.`;
  }
  if (
    lowerName.endsWith('.docx') ||
    lowerName.endsWith('.doc') ||
    lowerName.endsWith('.rtf') ||
    lowerName.endsWith('.odt') ||
    lowerMime.includes('wordprocessingml') ||
    lowerMime === 'application/msword'
  ) {
    return `"${filename}" is a Word document, not a plain-text (.txt) file. Open it in Word or Google Docs, select all text (Ctrl+A or Cmd+A), copy it, and paste it into the box below.`;
  }
  return `"${filename}" is not a plain-text (.txt) file. Open it in its usual app, select all text (Ctrl+A or Cmd+A), copy it, and paste it into the box below.`;
}

export async function readLocalTxtFile(
  file: ReadableLocalFile,
  maxBytes: number = MAX_TXT_FILE_BYTES,
  maxChars: number = MAX_RAW_RESUME_TEXT_LENGTH,
): Promise<TxtReadResult> {
  if (!isAllowedTxtFile(file.name, file.type)) {
    return {
      ok: false,
      reason: 'unsupported_type',
      message: buildUnsupportedFileMessage(file.name, file.type),
    };
  }

  if (file.size > maxBytes) {
    return {
      ok: false,
      reason: 'too_large',
      message: `File "${file.name}" exceeds the ${Math.round(maxBytes / 1024)} KiB limit.`,
    };
  }

  const buffer = await file.arrayBuffer();
  return decodeTxtBytes(new Uint8Array(buffer), file.name, maxBytes, maxChars);
}
