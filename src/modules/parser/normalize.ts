export const PARSER_RULES_VERSION = '1.0.0' as const;

export interface SourceLineRange {
  readonly startLine: number;
  readonly endLine: number;
}

export interface NormalizedLine {
  readonly lineNumber: number;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly raw: string;
  readonly normalized: string;
  readonly isBlank: boolean;
}

export interface NormalizedDocument {
  readonly rulesVersion: typeof PARSER_RULES_VERSION;
  readonly rawText: string;
  readonly normalizedText: string;
  readonly lines: ReadonlyArray<NormalizedLine>;
}

const ZERO_WIDTH_PATTERN = /[\u200B-\u200D\uFEFF\u00AD]/g;
const HORIZONTAL_WHITESPACE_PATTERN = /[\t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+/g;
const MULTI_SPACE_PATTERN = / {2,}/g;
const SMART_SINGLE_QUOTE_PATTERN = /[\u2018\u2019\u201A\u201B]/g;
const SMART_DOUBLE_QUOTE_PATTERN = /[\u201C\u201D\u201E\u201F]/g;

/**
 * Bullet prefixes commonly produced by plain text, Markdown, Word, and PDF copy-paste.
 */
export const BULLET_PREFIX_PATTERN = /^[-*•◦▪‣●○■□➢✓–▸➤⁃]\s+/;
export const BULLET_LINE_PATTERN = /^[-*•◦▪‣●○■□➢✓–▸➤⁃]\s+(.+)$/;

export function normalizeLineText(rawLine: string): string {
  return rawLine
    .replace(ZERO_WIDTH_PATTERN, '')
    .replace(SMART_SINGLE_QUOTE_PATTERN, "'")
    .replace(SMART_DOUBLE_QUOTE_PATTERN, '"')
    .replace(/\u2026/g, '...')
    .replace(HORIZONTAL_WHITESPACE_PATTERN, ' ')
    .replace(MULTI_SPACE_PATTERN, ' ')
    .trim();
}

/**
 * Produces a normalized parsing copy with 1-based line numbers and exact UTF-16 character offsets
 * mapped back to the untouched original rawText. Pure and deterministic (zero I/O).
 */
export function normalizeParsingCopy(rawText: string): NormalizedDocument {
  const lines: NormalizedLine[] = [];

  if (rawText.length === 0) {
    return {
      rulesVersion: PARSER_RULES_VERSION,
      rawText,
      normalizedText: '',
      lines,
    };
  }

  let lineNumber = 1;
  let startOffset = 0;
  let index = 0;

  while (index <= rawText.length) {
    const ch = rawText[index];
    const isEnd = index === rawText.length;
    const isCrlf = ch === '\r' && rawText[index + 1] === '\n';
    const isLineBreak = ch === '\n' || ch === '\r';

    if (isEnd || isLineBreak) {
      const endOffset = index;
      const raw = rawText.slice(startOffset, endOffset);
      const normalized = normalizeLineText(raw);

      lines.push({
        lineNumber,
        startOffset,
        endOffset,
        raw,
        normalized,
        isBlank: normalized.length === 0,
      });

      if (isEnd) {
        break;
      }

      index += isCrlf ? 2 : 1;
      startOffset = index;
      lineNumber += 1;
      continue;
    }

    index += 1;
  }

  return {
    rulesVersion: PARSER_RULES_VERSION,
    rawText,
    normalizedText: lines.map((line) => line.normalized).join('\n'),
    lines,
  };
}
