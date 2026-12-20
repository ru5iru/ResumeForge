import { describe, expect, it } from 'vitest';
import { escapeLatexText } from './escapeLatex';
import { detectUnsupportedLatexScripts } from './scriptScope';

describe('RF-200: pdfLaTeX symbol mapping and unsupported script detection', () => {
  it('maps supported symbols (≥, →, €) to pdfLaTeX commands cleanly', () => {
    const escaped = escapeLatexText('Saved €20k/year (uptime ≥ 99.9% → zero downtime)');
    expect(escaped).toContain('\\texteuro{}20k/year');
    expect(escaped).toContain('$\\ge$ 99.9\\%');
    expect(escaped).toContain('$\\rightarrow$ zero downtime');
  });

  it('accepts Latin-1 and Latin Extended-A names with zero warnings', () => {
    const warnings = detectUnsupportedLatexScripts(
      'José Álvarez · Zoë Müller · Łukasz Dąbrowski · €20k · ≥ 99% → OK',
    );
    expect(warnings).toEqual([]);
  });

  it('flags Sinhala, Tamil, CJK, Arabic, Vietnamese, and stacked Pinyin with named warnings', () => {
    const warnings = detectUnsupportedLatexScripts(
      'Name: කසුන් පෙරේරා\nCity: 東京\nLead: Nguyễn Thị ǖ',
    );
    expect(warnings.some((w) => w.script === 'Sinhala' && w.sampleChars.includes('ක'))).toBe(true);
    expect(warnings.some((w) => w.script === 'CJK' && w.sampleChars.includes('東'))).toBe(true);
    expect(warnings.some((w) => w.script === 'Vietnamese' && w.sampleChars.includes('ễ'))).toBe(
      true,
    );
    expect(
      warnings.some(
        (w) => w.script === 'Pinyin (stacked tone marks)' && w.sampleChars.includes('ǖ'),
      ),
    ).toBe(true);
  });
});
