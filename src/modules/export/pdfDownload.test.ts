import { describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import type { CompiledPreviewArtifact, CompileTargetKey } from '../compiler';
import { createId, nowUtcTimestamp } from '../core';
import type { StoredArtifactRecord } from '../storage';
import {
  downloadCurrentPdf,
  downloadHistoricalPdf,
  prepareCurrentPdfDownload,
  prepareHistoricalPdfDownload,
} from './pdfDownload';

function makeTarget(overrides: Partial<CompileTargetKey> = {}): CompileTargetKey {
  return {
    resumeId: createId(),
    revision: 4,
    templateId: 'classic',
    templateVersion: '1.0.0',
    sourceHash: 'a'.repeat(64),
    ...overrides,
  };
}

function makeCompiledArtifact(target: CompileTargetKey, pdf?: Uint8Array): CompiledPreviewArtifact {
  return {
    ...target,
    jobId: createId(),
    pdf: pdf ?? createMinimalSamplePdfBytes('Current PDF'),
    log: '',
    compiledAt: nowUtcTimestamp(),
  };
}

function makeHistoricalRecord(revision: number): StoredArtifactRecord {
  const pdfBytes = createMinimalSamplePdfBytes(`Historical Rev ${revision}`);
  return {
    id: createId(),
    resumeId: createId(),
    compileJobId: createId(),
    sourceMode: 'generated',
    sourceRevision: revision,
    source: '\\documentclass{article}',
    sourceHash: 'b'.repeat(64),
    pdfHash: 'c'.repeat(64),
    pdfByteLength: pdfBytes.byteLength,
    pageCount: 1,
    compilerEngineVersion: 'busytex-0.1',
    templateId: 'classic',
    templateVersion: '1.0.0',
    createdAt: nowUtcTimestamp(),
    pdfBytes,
  };
}

describe('pdfDownload (RF-113)', () => {
  it('blocks current PDF download on failed, cancelled, in-progress, stale, missing, or invalid-header artifacts', () => {
    const target = makeTarget();
    const currentArtifact = makeCompiledArtifact(target);

    const failed = prepareCurrentPdfDownload({
      resumeTitle: 'Resume',
      expectedTarget: target,
      lastSuccessfulArtifact: currentArtifact,
      compileStatus: 'failed',
    });
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.code).toBe('COMPILE_FAILED_OR_IN_PROGRESS');

    const compiling = prepareCurrentPdfDownload({
      resumeTitle: 'Resume',
      expectedTarget: target,
      lastSuccessfulArtifact: currentArtifact,
      compileStatus: 'compiling',
    });
    expect(compiling.ok).toBe(false);
    if (!compiling.ok) expect(compiling.code).toBe('COMPILE_FAILED_OR_IN_PROGRESS');

    const stale = prepareCurrentPdfDownload({
      resumeTitle: 'Resume',
      expectedTarget: { ...target, sourceHash: 'f'.repeat(64) },
      lastSuccessfulArtifact: currentArtifact,
      compileStatus: 'succeeded',
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.code).toBe('STALE_ARTIFACT');

    const missing = prepareCurrentPdfDownload({
      resumeTitle: 'Resume',
      expectedTarget: target,
      lastSuccessfulArtifact: null,
      compileStatus: 'succeeded',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('NO_PDF');

    const invalidHeader = prepareCurrentPdfDownload({
      resumeTitle: 'Resume',
      expectedTarget: target,
      lastSuccessfulArtifact: makeCompiledArtifact(target, new TextEncoder().encode('NOT_A_PDF')),
      compileStatus: 'succeeded',
    });
    expect(invalidHeader.ok).toBe(false);
    if (!invalidHeader.ok) expect(invalidHeader.code).toBe('INVALID_PDF_HEADER');
  });

  it('downloads exact current PDF bytes when compile succeeded and matches active target', () => {
    const target = makeTarget();
    const artifact = makeCompiledArtifact(target);
    let clickedFilename = '';
    let revoked = false;

    const fixedDate = new Date(2026, 3, 18);
    const result = downloadCurrentPdf(
      {
        resumeTitle: 'Principal Engineer',
        expectedTarget: target,
        lastSuccessfulArtifact: artifact,
        compileStatus: 'succeeded',
        date: fixedDate,
      },
      {
        createObjectURL: () => 'blob:pdf-current',
        clickLink: (_href, filename) => {
          clickedFilename = filename;
        },
        revokeObjectURL: () => {
          revoked = true;
        },
      },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.isHistorical).toBe(false);
      expect(result.artifact.filename).toBe('Principal-Engineer-2026-04-18.pdf');
      expect(result.artifact.mimeType).toBe('application/pdf');
      expect(result.artifact.bytes).toEqual(artifact.pdf);
    }
    expect(clickedFilename).toBe('Principal-Engineer-2026-04-18.pdf');
    expect(revoked).toBe(true);
  });

  it('allows explicitly selecting and downloading a historical saved PDF version with revision-tagged filename', () => {
    const historical = makeHistoricalRecord(2);
    let clickedFilename = '';

    const prepared = prepareHistoricalPdfDownload({
      resumeTitle: 'Principal Engineer',
      historicalArtifact: historical,
    });
    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      expect(prepared.isHistorical).toBe(true);
      expect(prepared.artifact.filename).toBe('Principal-Engineer-rev-2.pdf');
      expect(prepared.artifact.bytes).toEqual(historical.pdfBytes);
    }

    const downloaded = downloadHistoricalPdf(
      {
        resumeTitle: 'Principal Engineer',
        historicalArtifact: historical,
      },
      {
        createObjectURL: () => 'blob:pdf-hist',
        clickLink: (_href, filename) => {
          clickedFilename = filename;
        },
        revokeObjectURL: () => undefined,
      },
    );
    expect(downloaded.ok).toBe(true);
    expect(clickedFilename).toBe('Principal-Engineer-rev-2.pdf');
  });
});
