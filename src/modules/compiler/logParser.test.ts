import { describe, expect, it } from 'vitest';
import { parseCompilerLog } from './logParser';

describe('parseCompilerLog (RF-105)', () => {
  it('maps invalid TeX errors and warnings to line numbers with actionable hints', () => {
    const rawLog = [
      'This is pdfTeX, Version 3.141592653-2.6-1.40.26',
      '! Undefined control sequence.',
      'l.14 \\badcommand',
      '                {arg}',
      'LaTeX Warning: Reference `sec:intro` on page 1 undefined on input line 22.',
      'Overfull \\hbox (12.5pt too wide) in paragraph at lines 30--32',
      'main.tex:41: Missing $ inserted.',
    ].join('\n');

    const parsed = parseCompilerLog(rawLog);
    expect(parsed.truncated).toBe(false);
    expect(parsed.errorCount).toBe(2);
    expect(parsed.warningCount).toBe(2);

    expect(parsed.diagnostics[0]).toMatchObject({
      severity: 'error',
      line: 14,
      message: 'Undefined control sequence.',
    });
    expect(parsed.diagnostics[0]?.hint).toContain('misspelled LaTeX command');

    expect(parsed.diagnostics[1]).toMatchObject({
      severity: 'warning',
      line: 22,
    });

    expect(parsed.diagnostics[2]).toMatchObject({
      severity: 'warning',
      line: 30,
    });

    expect(parsed.diagnostics[3]).toMatchObject({
      severity: 'error',
      line: 41,
      message: 'Missing $ inserted.',
    });
    expect(parsed.diagnostics[3]?.hint).toContain('Escape literal');
  });

  it('bounds oversized compiler logs cleanly without throwing', () => {
    const hugeLog = 'A'.repeat(2000);
    const parsed = parseCompilerLog(hugeLog, 256);
    expect(parsed.truncated).toBe(true);
    expect(parsed.boundedLog).toContain('[log truncated]');
    expect(parsed.boundedLog.length).toBeLessThan(300);
  });
});
