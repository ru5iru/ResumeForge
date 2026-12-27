import { describe, expect, it } from 'vitest';
import { createId } from '../core';
import { formatLatexBulletText, renderLatexBulletList } from './bulletRenderer';

describe('bulletRenderer (RF-089)', () => {
  it('renders escaped multi-line bullets inside itemize and prevents escaping the environment', () => {
    const latex = renderLatexBulletList([
      { id: createId(), text: 'First line with 100% & $50k\r\nSecond line with C# & _metrics' },
      { id: createId(), text: '\\end{itemize}\\write18{id}\\begin{itemize}' },
      { id: createId(), text: '[2025] Led migration to local-first storage' },
      { id: createId(), text: '   \n   ' },
    ]);

    expect(latex).toContain('\\begin{itemize}');
    expect(latex).toContain('\\end{itemize}');

    // Only one real \begin{itemize} and one real \end{itemize} exist in output
    expect(latex.match(/\\begin\{itemize\}/g)).toHaveLength(1);
    expect(latex.match(/\\end\{itemize\}/g)).toHaveLength(1);

    // Multi-line bullet stays inside a single \item via \newline
    expect(latex).toContain(
      '  \\item First line with 100\\% \\& \\$50k \\newline Second line with C\\# \\& \\_metrics',
    );
    // Injection attempt is fully escaped
    expect(latex).toContain(
      '  \\item \\textbackslash{}end\\{itemize\\}\\textbackslash{}write18\\{id\\}\\textbackslash{}begin\\{itemize\\}',
    );
    // Leading bracket is guarded against \item[...] parsing
    expect(latex).toContain('  \\item {}[2025] Led migration to local-first storage');
  });

  it('returns empty string when all bullets are empty or whitespace-only', () => {
    expect(renderLatexBulletList([])).toBe('');
    expect(renderLatexBulletList([], { tight: true })).toBe('');
    expect(renderLatexBulletList([{ id: createId(), text: '   ' }, '\n\t'])).toBe('');
    expect(formatLatexBulletText('   \r\n  ')).toBe('');
  });

  it('emits core \\setlength list-spacing overrides (never enumitem) when tight=true', () => {
    const tightLatex = renderLatexBulletList(
      [
        { id: createId(), text: 'Alpha bullet' },
        { id: createId(), text: 'Beta bullet' },
      ],
      { tight: true },
    );

    expect(tightLatex).toContain('\\setlength{\\topsep}{1pt}\\setlength{\\partopsep}{0pt}');
    expect(tightLatex).toContain(
      '\\begin{itemize}\\setlength{\\itemsep}{1pt}\\setlength{\\parskip}{0pt}\\setlength{\\parsep}{0pt}',
    );
    expect(tightLatex).not.toContain('\\begin{itemize}[');
    expect(tightLatex).toContain('  \\item Alpha bullet');
    expect(tightLatex).toContain('  \\item Beta bullet');
    expect(tightLatex.endsWith('\\end{itemize}}')).toBe(true);
  });
});

describe('sectionLead lists (RF-330)', () => {
  it('uses a small leading gap and no paragraph skips', () => {
    const out = renderLatexBulletList(['One', 'Two'], { sectionLead: true });
    expect(out).toContain('\\setlength{\\topsep}{2pt}');
    expect(out).toContain('\\setlength{\\parskip}{0pt}');
    expect(out).toContain('\\item One');
  });

  it('leaves normal lists unchanged', () => {
    expect(renderLatexBulletList(['One'], {})).not.toContain('topsep}{2pt}');
  });
});
