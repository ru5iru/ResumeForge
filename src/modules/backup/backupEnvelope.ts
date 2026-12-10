import { z } from 'zod';
import { computeSha256Hex } from '../compiler';
import {
  entityIdSchema,
  generatedArtifactSchema,
  resumeDocumentSchema,
  sha256HexSchema,
  sourceOverrideSchema,
  utcTimestampSchema,
  versionSnapshotSchema,
  type Sha256Hex,
} from '../core';

export const BACKUP_ENVELOPE_FORMAT = 'resumeforge-backup' as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MiB hard cap
export const MAX_EMBEDDED_ARTIFACT_BYTES = 2 * 1024 * 1024; // 2 MiB per embedded PDF

export const PLAINTEXT_BACKUP_WARNING =
  'Unencrypted plaintext backup: this JSON file contains your personal resume data and contact details in readable form. Store and handle it securely.';

export const BACKUP_SCOPES = ['single-resume', 'full-backup'] as const;
export const backupScopeSchema = z.enum(BACKUP_SCOPES);
export type BackupScope = z.infer<typeof backupScopeSchema>;

export const ARTIFACT_ENCODING_POLICIES = ['omitted', 'base64-bounded'] as const;
export const artifactEncodingPolicySchema = z.enum(ARTIFACT_ENCODING_POLICIES);
export type ArtifactEncodingPolicy = z.infer<typeof artifactEncodingPolicySchema>;

const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const backupPreferenceSchema = z
  .object({
    key: z
      .string()
      .min(1)
      .max(120)
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Preference key cannot contain control characters',
      ),
    schemaVersion: z.literal(1),
    value: z.unknown(),
    updatedAt: utcTimestampSchema,
  })
  .strict();

export type BackupPreferenceRecord = z.infer<typeof backupPreferenceSchema>;

export const encodedBackupArtifactSchema = generatedArtifactSchema.extend({
  encoding: z.literal('base64'),
  pdfBase64: z.string().min(1),
});

export type EncodedBackupArtifact = z.infer<typeof encodedBackupArtifactSchema>;

export const backupPayloadSchema = z
  .object({
    resumes: z.array(resumeDocumentSchema).max(500),
    sourceOverrides: z.array(sourceOverrideSchema).max(500),
    versions: z.array(versionSnapshotSchema).max(2000),
    artifacts: z.array(encodedBackupArtifactSchema).max(200),
    preferences: z.array(backupPreferenceSchema).max(200),
  })
  .strict();

export type BackupPayload = z.infer<typeof backupPayloadSchema>;

export const backupEnvelopeSchema = z
  .object({
    format: z.literal(BACKUP_ENVELOPE_FORMAT),
    schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
    backupId: entityIdSchema,
    scope: backupScopeSchema,
    exportedAt: utcTimestampSchema,
    plaintextWarning: z.string().min(1).max(500),
    artifactPolicy: artifactEncodingPolicySchema,
    omittedArtifactCount: z.number().int().min(0),
    payloadSha256: sha256HexSchema,
    payload: backupPayloadSchema,
  })
  .strict();

export type BackupEnvelope = z.infer<typeof backupEnvelopeSchema>;

/**
 * Encodes binary bytes to standard base64 using web-standard `btoa` in chunks
 * so large PDFs never overflow argument-stack limits.
 */
export function encodeBytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Decodes standard base64 back into exact `Uint8Array` bytes.
 */
export function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Computes the deterministic SHA-256 hex digest of a backup payload.
 */
export async function computeBackupPayloadHash(payload: BackupPayload): Promise<Sha256Hex> {
  return computeSha256Hex(new TextEncoder().encode(JSON.stringify(payload)));
}
