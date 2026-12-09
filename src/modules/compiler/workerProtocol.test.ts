import { describe, expect, it } from 'vitest';
import {
  COMPILER_PROTOCOL_VERSION,
  createTransferableSuccessResult,
  parseWorkerRequestMessage,
  parseWorkerResponseMessage,
  toTransferablePdfBuffer,
} from './workerProtocol';

describe('workerProtocol (RF-101)', () => {
  it('validates typed init, compile, cancel, ready, progress, and transferable PDF result messages', () => {
    expect(
      parseWorkerRequestMessage({
        type: 'init',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
        assetBaseUrl: '/compiler/busytex',
      }).ok,
    ).toBe(true);

    expect(
      parseWorkerRequestMessage({
        type: 'compile',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
        jobId: 'job-1',
        source: '\\documentclass{article}\\begin{document}Hi\\end{document}',
        timeoutMs: 10000,
      }).ok,
    ).toBe(true);

    expect(
      parseWorkerRequestMessage({
        type: 'cancel',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
        jobId: 'job-1',
      }).ok,
    ).toBe(true);

    expect(
      parseWorkerResponseMessage({
        type: 'progress',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
        jobId: 'job-1',
        stage: 'compiling',
        line: 'Running pdflatex...',
      }).ok,
    ).toBe(true);

    // Safe byte transfer from a subarray does not leak surrounding backing buffer bytes
    const sharedBacking = new Uint8Array(64);
    const pdfContent = new TextEncoder().encode('%PDF-1.4\n%%EOF');
    sharedBacking.set(pdfContent, 10);
    const subView = sharedBacking.subarray(10, 10 + pdfContent.byteLength);

    const { message, transfer } = createTransferableSuccessResult('job-1', subView, 'ok');
    expect(transfer).toHaveLength(1);
    expect(transfer[0]).toBe(message.pdfBuffer);
    expect(message.pdfBuffer.byteLength).toBe(pdfContent.byteLength);
    expect(message.pdfBuffer).not.toBe(sharedBacking.buffer);

    const parsed = parseWorkerResponseMessage(message);
    expect(parsed.ok).toBe(true);
    expect(toTransferablePdfBuffer(subView).byteLength).toBe(pdfContent.byteLength);
  });

  it('rejects unknown message types, wrong protocol versions, and invalid PDF buffers', () => {
    expect(
      parseWorkerRequestMessage({
        type: 'shell_exec',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
      }).ok,
    ).toBe(false);

    expect(
      parseWorkerRequestMessage({
        type: 'init',
        protocolVersion: 99,
        assetBaseUrl: '/compiler/busytex',
      }).ok,
    ).toBe(false);

    expect(
      parseWorkerResponseMessage({
        type: 'unknown_event',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
      }).ok,
    ).toBe(false);

    expect(
      parseWorkerResponseMessage({
        type: 'result',
        protocolVersion: COMPILER_PROTOCOL_VERSION,
        jobId: 'job-1',
        status: 'success',
        pdfBuffer: new TextEncoder().encode('NOT_A_PDF').slice().buffer,
        log: '',
      }).ok,
    ).toBe(false);
  });
});
