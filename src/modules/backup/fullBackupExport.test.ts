import { describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { createEmptyResumeDocument, createId, nowUtcTimestamp } from '../core';
import type { StoredArtifactRecord } from '../storage';
import { decodeBase64ToBytes } from './backupEnvelope';
import { buildFullBackupExport } from './fullBackupExport';

function makeStoredArtifact(resumeId: string, pdfBytes: Uint8Array): StoredArtifactRecord {
  return {
    id: createId(),
    resumeId,
    compileJobId: createId(),
    sourceMode: 'generated',
    sourceRevision: 1,
    source: '\\documentclass{article}',
    sourceHash: 'a'.repeat(64),
    pdfHash: 'b'.repeat(64),
    pdfByteLength: pdfBytes.byteLength,
    pageCount: 1,
    compilerEngineVersion: 'busytex-0.1.0',
    templateId: 'classic',
    templateVersion: '1.0.0',
    createdAt: nowUtcTimestamp(),
    pdfBytes,
  };
}

describe('fullBackupExport (RF-132)', () => {
  it('omits PDF artifacts by default with clear omission policy and embeds bounded artifacts when requested', async () => {
    const r1 = createEmptyResumeDocument('Resume One');
    const r2 = createEmptyResumeDocument('Resume Two');
    const smallPdf = createMinimalSamplePdfBytes('Small PDF');
    const largePdf = new Uint8Array(2048).fill(0x41);

    const a1 = makeStoredArtifact(r1.id, smallPdf);
    const a2 = makeStoredArtifact(r2.id, largePdf);

    // Default: omit artifacts cleanly
    const defaultExport = await buildFullBackupExport({
      resumes: [r1, r2],
      artifacts: [a1, a2],
    });
    expect(defaultExport.ok).toBe(true);
    if (!defaultExport.ok) return;
    expect(defaultExport.envelope.scope).toBe('full-backup');
    expect(defaultExport.envelope.artifactPolicy).toBe('omitted');
    expect(defaultExport.envelope.omittedArtifactCount).toBe(2);
    expect(defaultExport.envelope.payload.artifacts).toHaveLength(0);
    expect(defaultExport.omissionReasons[0]).toContain('Omitted 2 compiled PDF artifact(s)');

    // Opt-in with tight per-artifact cap: embeds smallPdf, omits largePdf cleanly
    const boundedExport = await buildFullBackupExport({
      resumes: [r1, r2],
      artifacts: [a1, a2],
      includeArtifacts: true,
      maxArtifactBytes: 1024,
    });
    expect(boundedExport.ok).toBe(true);
    if (!boundedExport.ok) return;
    expect(boundedExport.envelope.artifactPolicy).toBe('base64-bounded');
    expect(boundedExport.envelope.payload.artifacts).toHaveLength(1);
    expect(boundedExport.envelope.omittedArtifactCount).toBe(1);
    expect(decodeBase64ToBytes(boundedExport.envelope.payload.artifacts[0]!.pdfBase64)).toEqual(
      smallPdf,
    );
  });

  it('rejects backups that exceed the configured maximum byte bound', async () => {
    const resume = createEmptyResumeDocument('Too Big For Tiny Limit');
    const outcome = await buildFullBackupExport({
      resumes: [resume],
      maxBackupBytes: 200,
    });

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('BACKUP_TOO_LARGE');
      expect(outcome.byteLength).toBeGreaterThan(200);
    }
  });
});
