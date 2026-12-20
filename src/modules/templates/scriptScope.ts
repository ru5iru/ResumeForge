export interface UnsupportedScriptWarning {
  readonly code: 'UNSUPPORTED_SCRIPT';
  readonly script: string;
  readonly firstLine: number;
  readonly count: number;
  readonly sampleChars: readonly string[];
  readonly sampleCodePoints: readonly string[];
  readonly message: string;
}

const SUPPORTED_PUNCTUATION_AND_SYMBOLS = new Set([
  0x0009,
  0x000a,
  0x000d,
  0x00a9, // ©
  0x00ae, // ®
  0x00b1, // ±
  0x00b7, // ·
  0x00d7, // ×
  0x00f7, // ÷
  0x2013, // –
  0x2014, // —
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2022, // •
  0x2026, // …
  0x20ac, // €
  0x2122, // ™
  0x2190, // ←
  0x2192, // →
  0x221e, // ∞
  0x2248, // ≈
  0x2260, // ≠
  0x2264, // ≤
  0x2265, // ≥
]);

const SCRIPT_RANGES: ReadonlyArray<{
  readonly name: string;
  readonly start: number;
  readonly end: number;
}> = [
  { name: 'Vietnamese', start: 0x1e00, end: 0x1eff },
  { name: 'Vietnamese', start: 0x01a0, end: 0x01a1 },
  { name: 'Vietnamese', start: 0x01af, end: 0x01b0 },
  { name: 'Pinyin (stacked tone marks)', start: 0x01d5, end: 0x01dc },
  { name: 'Latin Extended-B', start: 0x0180, end: 0x024f },
  { name: 'Sinhala', start: 0x0d80, end: 0x0dff },
  { name: 'Tamil', start: 0x0b80, end: 0x0bff },
  { name: 'Devanagari', start: 0x0900, end: 0x097f },
  { name: 'Arabic', start: 0x0600, end: 0x06ff },
  { name: 'Hebrew', start: 0x0590, end: 0x05ff },
  { name: 'Cyrillic', start: 0x0400, end: 0x04ff },
  { name: 'Greek', start: 0x0370, end: 0x03ff },
  { name: 'CJK', start: 0x4e00, end: 0x9fff },
  { name: 'Hiragana/Katakana', start: 0x3040, end: 0x30ff },
  { name: 'Hangul', start: 0xac00, end: 0xd7af },
];

export function isSupportedPdfLatexCodePoint(codePoint: number): boolean {
  if (codePoint >= 0x0020 && codePoint <= 0x007e) return true;
  if (codePoint >= 0x00a0 && codePoint <= 0x00ff) return true;
  if (codePoint >= 0x0100 && codePoint <= 0x017f) return true;
  return SUPPORTED_PUNCTUATION_AND_SYMBOLS.has(codePoint);
}

function classifyUnsupportedScript(codePoint: number): string {
  for (const range of SCRIPT_RANGES) {
    if (codePoint >= range.start && codePoint <= range.end) {
      return range.name;
    }
  }
  return 'Other/Non-Latin';
}

/**
 * Detects characters outside the ADR-0002 pdfLaTeX + Latin Modern script scope
 * (Basic Latin, Latin-1 Supplement, Latin Extended-A, and mapped resume symbols)
 * so unsupported scripts such as Sinhala, Tamil, CJK, or Arabic trigger an
 * explicit named warning before compilation rather than failing cryptically or
 * being silently dropped.
 */
export function detectUnsupportedLatexScripts(source: string): readonly UnsupportedScriptWarning[] {
  const byScript = new Map<
    string,
    {
      script: string;
      firstLine: number;
      count: number;
      sampleChars: string[];
      sampleCodePoints: string[];
    }
  >();

  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const line = lines[lineIdx] ?? '';
    for (const ch of Array.from(line)) {
      const cp = ch.codePointAt(0);
      if (cp === undefined || isSupportedPdfLatexCodePoint(cp)) {
        continue;
      }
      const script = classifyUnsupportedScript(cp);
      let entry = byScript.get(script);
      if (!entry) {
        entry = {
          script,
          firstLine: lineIdx + 1,
          count: 0,
          sampleChars: [],
          sampleCodePoints: [],
        };
        byScript.set(script, entry);
      }
      entry.count += 1;
      const hex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
      if (entry.sampleChars.length < 5 && !entry.sampleChars.includes(ch)) {
        entry.sampleChars.push(ch);
        entry.sampleCodePoints.push(hex);
      }
    }
  }

  return Array.from(byScript.values()).map((entry) => ({
    code: 'UNSUPPORTED_SCRIPT',
    script: entry.script,
    firstLine: entry.firstLine,
    count: entry.count,
    sampleChars: entry.sampleChars,
    sampleCodePoints: entry.sampleCodePoints,
    message: `The PDF compiler cannot reliably render ${entry.script} text (line ${entry.firstLine}: ${entry.sampleChars.join(' ')}). Built-in pdfLaTeX supports Basic Latin, Latin-1 (Western/Nordic), Latin Extended-A (Polish, Czech, Hungarian, Turkish, Baltic), and common resume symbols; Vietnamese, stacked Pinyin tone marks, and non-Latin scripts are not bundled. Your text is kept in the .tex export.`,
  }));
}
