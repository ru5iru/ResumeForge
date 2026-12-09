import { describe, expect, it } from 'vitest';
import { escapeLatexInline, escapeLatexText } from './escapeLatex';

describe('escapeLatexText & escapeLatexInline (RF-085)', () => {
  it('escapes all ten LaTeX special characters exactly once in a single pass', () => {
    const allTen = '\\ { } $ & % # _ ^ ~';
    expect(escapeLatexText(allTen)).toBe(
      '\\textbackslash{} \\{ \\} \\$ \\& \\% \\# \\_ \\textasciicircum{} \\textasciitilde{}',
    );
  });

  it('neutralizes LaTeX command and environment injection attempts', () => {
    const malicious = '\\write18{id} \\input{/etc/passwd} \\end{itemize}\\section{Injected}';
    const escaped = escapeLatexText(malicious);

    expect(escaped).toBe(
      '\\textbackslash{}write18\\{id\\} \\textbackslash{}input\\{/etc/passwd\\} \\textbackslash{}end\\{itemize\\}\\textbackslash{}section\\{Injected\\}',
    );
    expect(escaped).not.toContain('\\write18');
    expect(escaped).not.toContain('\\input{');
    expect(escaped).not.toContain('\\end{itemize}');
    expect(escaped).not.toContain('\\section{');
  });

  it('preserves realistic resume punctuation and Unicode text while stripping control bytes', () => {
    expect(escapeLatexText('C++ & C# — 100% $50k_bonus ^2 ~home')).toBe(
      'C++ \\& C\\# — 100\\% \\$50k\\_bonus \\textasciicircum{}2 \\textasciitilde{}home',
    );
    expect(escapeLatexText('Line 1\r\nLine 2\u0000cleaned')).toBe('Line 1\nLine 2cleaned');
    expect(escapeLatexInline('First\nSecond\tThird & Co.')).toBe('First Second Third \\& Co.');
  });
});
