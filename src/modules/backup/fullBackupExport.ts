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
import type { DownloadableFileArtifact } from '../export';
import type { StoredArtifactRecord } from '../storage';
import {
  BACKUP_ENVELOPE_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupEnvelopeSchema,
  backupPreferenceSchema,
  computeBackupPayloadHash,
  encodeBytesToBase64,
  encodedBackupArtifactSchema,
  MAX_BACKUP_BYTES,
  MAX_EMBEDDED_ARTIFACT_BYTES,
  PLAINTEXT_BACKUP_WARNING,
  type BackupEnvelope,
  type BackupPayload,
  type BackupPreferenceRecord,
  type EncodedBackupArtifact,
} from './backupEnvelope';

export const MAX_FULL_BACKUP_VERSIONS = 2000;

export interface FullBackupExportInput {
  readonly resumes: readonly ResumeDocument[];
  readonly sourceOverrides?: readonly SourceOverride[];
  readonly versions?: readonly VersionSnapshot[];
  readonly artifacts?: readonly StoredArtifactRecord[];
  readonly preferences?: readonly BackupPreferenceRecord[];
  readonly includeArtifacts?: boolean;
  readonly maxBackupBytes?: number;
  readonly maxArtifactBytes?: number;
  readonly maxVersions?: number;
}

export type FullBackupExportOutcome =
  | {
      readonly ok: true;
      readonly envelope: BackupEnvelope;
      readonly json: string;
      readonly artifact: DownloadableFileArtifact;
      readonly omissionReasons: readonly string[];
      readonly omittedVersionCount: number;
    }
  | {
      readonly ok: false;
      readonly code: 'BACKUP_TOO_LARGE';
      readonly message: string;
      readonly byteLength: number;
      readonly maxBytes: number;
    };

/**
 * Exports all local resumes, custom overrides, version snapshots, preferences,
 * and optional size-bounded PDF artifacts into a single local JSON backup with
 * explicit omission reporting and zero network activity.
 */
export async function buildFullBackupExport(
  input: FullBackupExportInput,
): Promise<FullBackupExportOutcome> {
  const maxBackupBytes = input.maxBackupBytes ?? MAX_BACKUP_BYTES;
  const maxArtifactBytes = input.maxArtifactBytes ?? MAX_EMBEDDED_ARTIFACT_BYTES;
  const maxVersions = Math.min(
    MAX_FULL_BACKUP_VERSIONS,
    Math.max(0, input.maxVersions ?? MAX_FULL_BACKUP_VERSIONS),
  );
  const includeArtifacts = input.includeArtifacts === true;

  const resumes = input.resumes.map((r) => resumeDocumentSchema.parse(structuredClone(r)));
  const sourceOverrides = (input.sourceOverrides ?? []).map((o) =>
    sourceOverrideSchema.parse(structuredClone(o)),
  );
  const allVersions = (input.versions ?? []).map((v) =>
    versionSnapshotSchema.parse(structuredClone(v)),
  );
  const preferences = (input.preferences ?? []).map((p) =>
    backupPreferenceSchema.parse(structuredClone(p)),
  );

  const rawArtifacts = input.artifacts ?? [];
  const encodedArtifacts: EncodedBackupArtifact[] = [];
  const omissionReasons: string[] = [];
  let omittedArtifactCount = 0;
  let omittedVersionCount = 0;

  let versions = allVersions;
  if (allVersions.length > maxVersions) {
    // Keep newest versions deterministically by createdAt descending
    const sortedNewestFirst = [...allVersions].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    versions = sortedNewestFirst.slice(0, maxVersions);
    omittedVersionCount = allVersions.length - versions.length;
    omissionReasons.push(
      `Omitted ${omittedVersionCount} oldest version snapshot(s) to stay within the ${maxVersions}-version full backup cap. Export individual resumes to preserve complete per-resume history.`,
    );
  }

  if (!includeArtifacts) {
    omittedArtifactCount = rawArtifacts.length;
    if (rawArtifacts.length > 0) {
      omissionReasons.push(
        `Omitted ${rawArtifacts.length} compiled PDF artifact(s) by default; recompile from saved LaTeX or enable artifact embedding.`,
      );
    }
  } else {
    // Estimate base payload bytes first so we only embed artifacts that fit within maxBackupBytes
    const basePayloadSize = new TextEncoder().encode(
      JSON.stringify({ resumes, sourceOverrides, versions, artifacts: [], preferences }),
    ).byteLength;
    let runningBytes = basePayloadSize + 1024; // envelope metadata overhead

    for (const stored of rawArtifacts) {
      if (stored.pdfBytes.byteLength > maxArtifactBytes) {
        omittedArtifactCount += 1;
        omissionReasons.push(
          `Omitted artifact ${stored.id} (${stored.pdfBytes.byteLength} bytes exceeds per-artifact cap of ${maxArtifactBytes} bytes).`,
        );
        continue;
      }

      const { pdfBytes, ...metadata } = stored;
      const encoded = encodedBackupArtifactSchema.parse({
        ...structuredClone(metadata),
        encoding: 'base64',
        pdfBase64: encodeBytesToBase64(pdfBytes),
      });

      const entryBytes = new TextEncoder().encode(JSON.stringify(encoded)).byteLength + 2;
      if (runningBytes + entryBytes > maxBackupBytes) {
        omittedArtifactCount += 1;
        omissionReasons.push(
          `Omitted artifact ${stored.id} because embedding it would exceed the ${maxBackupBytes}-byte backup size limit.`,
        );
        continue;
      }

      encodedArtifacts.push(encoded);
      runningBytes += entryBytes;
    }
  }

  const activeVersions = versions;
  const buildEnvelopeAndBytes = async (
    currentVersions: readonly VersionSnapshot[],
  ): Promise<{ envelope: BackupEnvelope; json: string; bytes: Uint8Array; exportedAt: string }> => {
    const payload: BackupPayload = {
      resumes,
      sourceOverrides,
      versions: [...currentVersions],
      artifacts: encodedArtifacts,
      preferences,
    };
    const payloadSha256 = await computeBackupPayloadHash(payload);
    const exportedAt = nowUtcTimestamp();
    const envelope = backupEnvelopeSchema.parse({
      format: BACKUP_ENVELOPE_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      backupId: createId(),
      scope: 'full-backup',
      exportedAt,
      plaintextWarning: PLAINTEXT_BACKUP_WARNING,
      artifactPolicy: includeArtifacts ? 'base64-bounded' : 'omitted',
      omittedArtifactCount,
      payloadSha256,
      payload,
    });
    const json = JSON.stringify(envelope, null, 2);
    const bytes = new TextEncoder().encode(json);
    return { envelope, json, bytes, exportedAt };
  };

  let built = await buildEnvelopeAndBytes(activeVersions);

  if (built.bytes.byteLength > maxBackupBytes && activeVersions.length > 0) {
    // Progressively trim oldest versions (keeping newest first) to fit within maxBackupBytes
    const sortedNewestFirst = [...activeVersions].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    let low = 0;
    let high = sortedNewestFirst.length - 1;
    let bestFit: typeof built | null = null;
    let bestCount = 0;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const attempt = await buildEnvelopeAndBytes(sortedNewestFirst.slice(0, mid));
      if (attempt.bytes.byteLength <= maxBackupBytes) {
        bestFit = attempt;
        bestCount = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    if (bestFit) {
      const droppedForSize = versions.length - bestCount;
      omittedVersionCount += droppedForSize;
      omissionReasons.push(
        `Omitted ${droppedForSize} older version snapshot(s) to stay within the ${maxBackupBytes}-byte full backup size cap. Export individual resumes from the Dashboard to preserve full history.`,
      );
      built = bestFit;
    } else {
      built = await buildEnvelopeAndBytes([]);
    }
  }

  if (built.bytes.byteLength > maxBackupBytes) {
    return {
      ok: false,
      code: 'BACKUP_TOO_LARGE',
      message: `Full backup size (${built.bytes.byteLength} bytes) exceeds the ${maxBackupBytes}-byte limit even after omitting version history. Export individual resumes one at a time from the Dashboard or Editor instead.`,
      byteLength: built.bytes.byteLength,
      maxBytes: maxBackupBytes,
    };
  }

  const dateStamp = built.exportedAt.slice(0, 10);
  return {
    ok: true,
    envelope: built.envelope,
    json: built.json,
    artifact: {
      filename: `resumeforge-full-backup-${dateStamp}.json`,
      mimeType: 'application/json;charset=utf-8',
      bytes: built.bytes,
      byteLength: built.bytes.byteLength,
    },
    omissionReasons,
    omittedVersionCount,
  };
}
