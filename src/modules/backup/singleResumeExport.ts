import {
  createId,
  nowUtcTimestamp,
  resumeDocumentSchema,
  sourceOverrideSchema,
  versionSnapshotSchema,
  type ResumeDocument,
  type SourceOverride,
  type VersionSnapshot,
} from '../core';
import { sanitizeDownloadBaseName, type DownloadableFileArtifact } from '../export';
import {
  BACKUP_ENVELOPE_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupEnvelopeSchema,
  backupPreferenceSchema,
  computeBackupPayloadHash,
  PLAINTEXT_BACKUP_WARNING,
  type BackupEnvelope,
  type BackupPayload,
  type BackupPreferenceRecord,
} from './backupEnvelope';

export interface ExportSingleResumeInput {
  readonly resume: ResumeDocument;
  readonly sourceOverride?: SourceOverride | null;
  readonly versions?: readonly VersionSnapshot[];
  readonly preferences?: readonly BackupPreferenceRecord[];
}

export interface SingleResumeExportResult {
  readonly envelope: BackupEnvelope;
  readonly json: string;
  readonly artifact: DownloadableFileArtifact;
}

/**
 * Exports a single resume along with its optional custom LaTeX override,
 * version snapshots, and layout/app preferences as a validated UTF-8 JSON
 * `BackupEnvelope` that round-trips canonical fields and retains Unicode verbatim.
 */
export async function buildSingleResumeBackupExport(
  input: ExportSingleResumeInput,
): Promise<SingleResumeExportResult> {
  const resume = resumeDocumentSchema.parse(structuredClone(input.resume));

  const sourceOverrides: SourceOverride[] = [];
  if (input.sourceOverride) {
    const validatedOverride = sourceOverrideSchema.parse(structuredClone(input.sourceOverride));
    if (validatedOverride.resumeId !== resume.id) {
      throw new Error('Source override resumeId does not match exported resume.id.');
    }
    sourceOverrides.push(validatedOverride);
  }

  const versions = (input.versions ?? [])
    .filter((v) => v.resumeId === resume.id)
    .map((v) => versionSnapshotSchema.parse(structuredClone(v)));

  const preferences = (input.preferences ?? []).map((p) =>
    backupPreferenceSchema.parse(structuredClone(p)),
  );

  const payload: BackupPayload = {
    resumes: [resume],
    sourceOverrides,
    versions,
    artifacts: [],
    preferences,
  };

  const payloadSha256 = await computeBackupPayloadHash(payload);

  const envelope = backupEnvelopeSchema.parse({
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
  });

  const json = JSON.stringify(envelope, null, 2);
  const bytes = new TextEncoder().encode(json);
  const filename = `${sanitizeDownloadBaseName(resume.title)}-backup.json`;

  return {
    envelope,
    json,
    artifact: {
      filename,
      mimeType: 'application/json;charset=utf-8',
      bytes,
      byteLength: bytes.byteLength,
    },
  };
}
