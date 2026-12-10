import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId, nowUtcTimestamp } from '../core';
import {
  BACKUP_ENVELOPE_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupEnvelopeSchema,
  computeBackupPayloadHash,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  PLAINTEXT_BACKUP_WARNING,
  type BackupEnvelope,
  type BackupPayload,
} from './backupEnvelope';

describe('backupEnvelope (RF-130)', () => {
  it('validates a complete versioned backup envelope with IDs, SHA-256 payload hash, resume data, and plaintext warning', async () => {
    const resume = createEmptyResumeDocument('Envelope Resume');
    const payload: BackupPayload = {
      resumes: [resume],
      sourceOverrides: [],
      versions: [],
      artifacts: [],
      preferences: [
        {
          key: 'theme',
          schemaVersion: 1,
          value: 'light',
          updatedAt: nowUtcTimestamp(),
        },
      ],
    };

    const payloadSha256 = await computeBackupPayloadHash(payload);
    const envelope: BackupEnvelope = {
      format: BACKUP_ENVELOPE_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      backupId: createId(),
      scope: 'single-resume',
      exportedAt: nowUtcTimestamp(),
      plaintextWarning: PLAINTEXT_BACKUP_WARNING,
      artifactPolicy: 'omitted',
      omittedArtifactCount: 0,
      payloadSha256,
      payload,
    };

    const parsed = backupEnvelopeSchema.safeParse(envelope);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.schemaVersion).toBe(1);
      expect(parsed.data.plaintextWarning).toContain('Unencrypted plaintext backup');
      expect(parsed.data.payloadSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(parsed.data.payload.resumes[0]?.id).toBe(resume.id);
    }
  });

  it('round-trips binary artifact bytes cleanly via base64 helpers and rejects future versions or missing plaintext warnings', () => {
    const sampleBytes = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x00, 0xff,
    ]);
    const encoded = encodeBytesToBase64(sampleBytes);
    expect(decodeBase64ToBytes(encoded)).toEqual(sampleBytes);

    const badVersion = backupEnvelopeSchema.safeParse({
      format: BACKUP_ENVELOPE_FORMAT,
      schemaVersion: 99,
      backupId: createId(),
      scope: 'full-backup',
      exportedAt: nowUtcTimestamp(),
      plaintextWarning: '',
      artifactPolicy: 'omitted',
      omittedArtifactCount: 0,
      payloadSha256: 'a'.repeat(64),
      payload: {
        resumes: [],
        sourceOverrides: [],
        versions: [],
        artifacts: [],
        preferences: [],
      },
    });
    expect(badVersion.success).toBe(false);
  });
});
