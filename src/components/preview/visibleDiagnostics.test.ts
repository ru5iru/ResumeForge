import { describe, expect, it } from 'vitest';
import type { CompilerDiagnostic } from '../../modules/compiler/logParser';
import { visibleDiagnostics } from './visibleDiagnostics';

const script: CompilerDiagnostic = {
  id: 'busytex-unsupported-script-sinhala',
  severity: 'error',
  line: 18,
  message: 'The PDF compiler cannot reliably render Sinhala text.',
  rawExcerpt: 'x',
};
const other: CompilerDiagnostic = {
  id: 'busytex-missing-end-doc',
  severity: 'error',
  line: 40,
  message: 'Missing \\end{document} terminator.',
  rawExcerpt: '',
};

describe('visibleDiagnostics (RF-326)', () => {
  it('drops the unsupported-script entry only while its alert is showing', () => {
    expect(visibleDiagnostics([script, other], 'blocked')).toEqual([other]);
    expect(visibleDiagnostics([script, other], null)).toEqual([script, other]);
  });
});
