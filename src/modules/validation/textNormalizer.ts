import type { ExtractedPdfText } from './pdfTextExtractor';

export interface NormalizedExtractedPage {
  readonly pageNumber: number;
  readonly text: string;
  readonly matchText: string;
}

export interface NormalizedExtractedPdf {
  readonly pageCount: number;
  readonly pages: readonly NormalizedExtractedPage[];
  readonly fullText: string;
  readonly fullMatchText: string;
}

const ZERO_WIDTH_AND_SOFT_HYPHEN = /(?:\u00AD|\u200B|\u200C|\u200D|\uFEFF)/g;
const UNICODE_SPACES = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
const TYPOGRAPHIC_QUOTES_SINGLE = /[\u2018\u2019\u201A\u201B]/g;
const TYPOGRAPHIC_QUOTES_DOUBLE = /[\u201C\u201D\u201E\u201F]/g;

/**
 * Normalizes extracted PDF text using Unicode NFKC (expanding ligatures such as
 * ﬁ, ﬂ, ﬃ, ﬄ), stripping zero-width/soft-hyphen artifacts, rejoining wrapped
 * hyphenated line breaks, and normalizing whitespace while preserving technical
 * and contact punctuation (C++, C#, @, %, &, $, +, /, _, -, accented letters).
 */
export function normalizeExtractedText(raw: string): string {
  if (raw.length === 0) {
    return '';
  }

  const normalized = raw
    .normalize('NFKC')
    .replace(ZERO_WIDTH_AND_SOFT_HYPHEN, '')
    .replace(/\r\n?/g, '\n')
    .replace(UNICODE_SPACES, ' ')
    .replace(TYPOGRAPHIC_QUOTES_SINGLE, "'")
    .replace(TYPOGRAPHIC_QUOTES_DOUBLE, '"')
    // Rejoin words broken across PDF line-wrap hyphens (e.g., "dis-\ntributed" -> "distributed", "Type-\nScript" -> "TypeScript")
    .replace(/([A-Za-z])-\n([A-Za-z])/g, '$1$2');

  const lines = normalized.split('\n').map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim());

  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Produces a single-line, case-folded, whitespace-normalized string for
 * deterministic anchor and token matching across line breaks.
 */
export function normalizeForTokenMatch(raw: string): string {
  return normalizeExtractedText(raw).replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Normalizes every page and full text of an `ExtractedPdfText` structure.
 */
export function normalizeExtractedPdfPages(extracted: ExtractedPdfText): NormalizedExtractedPdf {
  const pages: NormalizedExtractedPage[] = extracted.pages.map((page) => {
    const text = normalizeExtractedText(page.text);
    return {
      pageNumber: page.pageNumber,
      text,
      matchText: normalizeForTokenMatch(text),
    };
  });

  const fullText = normalizeExtractedText(extracted.fullText);
  return {
    pageCount: extracted.pageCount,
    pages,
    fullText,
    fullMatchText: normalizeForTokenMatch(fullText),
  };
}
