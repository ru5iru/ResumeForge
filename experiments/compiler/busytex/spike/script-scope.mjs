/**
 * Declared script scope for BusyTeX pdfLaTeX + T1 fontenc + Latin Modern (lmodern).
 * Supported: Basic Latin (U+0020–U+007E), Latin-1 Supplement (U+00A0–U+00FF),
 * Latin Extended-A (U+0100–U+017F), and common resume punctuation/dashes/bullets/currency.
 * Unsupported scripts (e.g., Sinhala, Tamil, Devanagari, Arabic, Cyrillic, Greek, CJK)
 * produce explicit structured warnings rather than silent glyph omission.
 */

const COMMON_PUNCTUATION = new Set([
  0x0009,
  0x000a,
  0x000d, // tab, LF, CR
  0x2013,
  0x2014, // en-dash, em-dash
  0x2018,
  0x2019,
  0x201c,
  0x201d, // curly quotes
  0x2022,
  0x2026, // bullet, ellipsis
  0x20ac, // Euro sign
]);

const SCRIPT_RANGES = [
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

export function isSupportedCodePoint(cp) {
  if (cp >= 0x0020 && cp <= 0x007e) return true; // Basic Latin
  if (cp >= 0x00a0 && cp <= 0x00ff) return true; // Latin-1 Supplement
  if (cp >= 0x0100 && cp <= 0x017f) return true; // Latin Extended-A (T1 + lmodern)
  return COMMON_PUNCTUATION.has(cp);
}

function classifyUnsupportedScript(cp) {
  for (const range of SCRIPT_RANGES) {
    if (cp >= range.start && cp <= range.end) return range.name;
  }
  return 'Other/Non-Latin';
}

export function detectUnsupportedScripts(text) {
  const warningsByScript = new Map();
  const lines = String(text).replaceAll('\r\n', '\n').split('\n');

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    for (const ch of lines[lineIdx]) {
      const cp = ch.codePointAt(0);
      if (isSupportedCodePoint(cp)) continue;
      const script = classifyUnsupportedScript(cp);
      if (!warningsByScript.has(script)) {
        warningsByScript.set(script, {
          code: 'UNSUPPORTED_SCRIPT',
          script,
          firstLine: lineIdx + 1,
          count: 0,
          sampleCodePoints: [],
          message: `Unsupported script "${script}" detected (declared pdfLaTeX/lmodern scope covers Latin + Latin-1 + Latin Extended-A). Characters may not render unless an explicit Unicode/XeTeX font configuration is added.`,
        });
      }
      const entry = warningsByScript.get(script);
      entry.count += 1;
      const hex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
      if (entry.sampleCodePoints.length < 5 && !entry.sampleCodePoints.includes(hex)) {
        entry.sampleCodePoints.push(hex);
      }
    }
  }

  return Array.from(warningsByScript.values());
}
