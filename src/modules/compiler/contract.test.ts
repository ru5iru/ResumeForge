import { describe, expect, it } from 'vitest';
import type { CompileRequest, CompileResult } from './contract';

function isSuccessResult(
  result: CompileResult,
): result is Extract<CompileResult, { readonly status: 'success' }> {
  return result.status === 'success';
}

describe('CompilerPort contract types', () => {
  it('narrows CompileResult discriminated union for success and failure states', () => {
    const request: CompileRequest = {
      jobId: 'job-001',
      source: '\\documentclass{article}\\begin{document}Hello\\end{document}',
      timeoutMs: 15_000,
    };

    const success: CompileResult = {
      jobId: request.jobId,
      status: 'success',
      pdf: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
      log: 'Output written on main.pdf',
    };

    const timeout: CompileResult = {
      jobId: request.jobId,
      status: 'timeout',
      code: 'COMPILE_TIMEOUT',
      log: 'Terminated runaway worker',
    };

    expect(isSuccessResult(success)).toBe(true);
    if (isSuccessResult(success)) {
      expect(success.pdf.length).toBe(5);
    }

    expect(isSuccessResult(timeout)).toBe(false);
    if (!isSuccessResult(timeout)) {
      expect(timeout.code).toBe('COMPILE_TIMEOUT');
    }
  });
});
