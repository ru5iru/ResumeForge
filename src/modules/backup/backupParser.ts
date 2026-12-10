import { hasValidPdfHeader } from '../compiler';
import type { StoredArtifactRecord } from '../storage';
import {
  BACKUP_ENVELOPE_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupEnvelopeSchema,
  computeBackupPayloadHash,
  decodeBase64ToBytes,
  MAX_BACKUP_BYTES,
  type BackupEnvelope,
} from './backupEnvelope';

export type BackupParseErrorCode =
  | 'OVERSIZED_BACKUP'
  | 'INVALID_UTF8'
  | 'INVALID_JSON'
  | 'PROTOTYPE_POLLUTION_KEY'
  | 'UNSUPPORTED_FORMAT'
  | 'FUTURE_OR_UNSUPPORTED_VERSION'
  | 'SCHEMA_VALIDATION_FAILED'
  | 'PAYLOAD_HASH_MISMATCH'
  | 'INVALID_ARTIFACT_BASE64';

export interface BackupParseIssue {
  readonly path: string;
  readonly message: string;
}

export type BackupParseResult =
  | {
      readonly ok: true;
      readonly envelope: BackupEnvelope;
      readonly decodedArtifacts: readonly StoredArtifactRecord[];
    }
  | {
      readonly ok: false;
      readonly code: BackupParseErrorCode;
      readonly message: string;
      readonly issues?: readonly BackupParseIssue[];
    };

export interface ParseBackupOptions {
  readonly maxBytes?: number;
}

const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

class PrototypePollutionKeyError extends Error {
  constructor(key: string) {
    super(`Backup JSON contains forbidden object key "${key}".`);
  }
}

/**
 * Strictly parses and validates an untrusted ResumeForge backup JSON string or
 * byte buffer without performing any storage writes. Enforces byte size cap,
 * prototype-pollution key rejection, schemaVersion checks, strict Zod schema
 * validation, SHA-256 payload integrity, and embedded PDF artifact decoding.
 */
export async function parseBackupJson(
  rawInput: string | Uint8Array,
  options: ParseBackupOptions = {},
): Promise<BackupParseResult> {
  const maxBytes = options.maxBytes ?? MAX_BACKUP_BYTES;
  const rawBytes = typeof rawInput === 'string' ? new TextEncoder().encode(rawInput) : rawInput;

  if (rawBytes.byteLength === 0) {
    return {
      ok: false,
      code: 'INVALID_JSON',
      message: 'Backup file is empty.',
    };
  }

  if (rawBytes.byteLength > maxBytes) {
    return {
      ok: false,
      code: 'OVERSIZED_BACKUP',
      message: `Backup size (${rawBytes.byteLength} bytes) exceeds maximum allowed limit of ${maxBytes} bytes.`,
    };
  }

  let jsonText: string;
  if (typeof rawInput === 'string') {
    jsonText = rawInput;
  } else {
    try {
      jsonText = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
    } catch {
      return {
        ok: false,
        code: 'INVALID_UTF8',
        message: 'Backup file is not valid UTF-8 text.',
      };
    }
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(jsonText, (key, value: unknown) => {
      if (FORBIDDEN_JSON_KEYS.has(key)) {
        throw new PrototypePollutionKeyError(key);
      }
      return value;
    });
  } catch (err) {
    if (err instanceof PrototypePollutionKeyError) {
      return {
        ok: false,
        code: 'PROTOTYPE_POLLUTION_KEY',
        message: err.message,
      };
    }
    return {
      ok: false,
      code: 'INVALID_JSON',
      message: `Malformed backup JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (typeof parsedRaw !== 'object' || parsedRaw === null || Array.isArray(parsedRaw)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      message: 'Backup JSON root must be an object.',
    };
  }

  const record = parsedRaw as Record<string, unknown>;
  if (record.format !== BACKUP_ENVELOPE_FORMAT) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      message: `Unsupported backup format. Expected "${BACKUP_ENVELOPE_FORMAT}".`,
    };
  }

  if (record.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      code: 'FUTURE_OR_UNSUPPORTED_VERSION',
      message: `Unsupported backup schema version (${String(record.schemaVersion)}). Supported version is ${BACKUP_SCHEMA_VERSION}.`,
    };
  }

  const validated = backupEnvelopeSchema.safeParse(record);
  if (!validated.success) {
    return {
      ok: false,
      code: 'SCHEMA_VALIDATION_FAILED',
      message: 'Backup envelope failed strict schema validation.',
      issues: validated.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  const expectedHash = await computeBackupPayloadHash(validated.data.payload);
  if (expectedHash !== validated.data.payloadSha256) {
    return {
      ok: false,
      code: 'PAYLOAD_HASH_MISMATCH',
      message:
        'Backup payload SHA-256 hash does not match envelope payloadSha256 (file may be corrupted or modified).',
    };
  }

  const decodedArtifacts: StoredArtifactRecord[] = [];
  for (const encoded of validated.data.payload.artifacts) {
    let pdfBytes: Uint8Array;
    try {
      pdfBytes = decodeBase64ToBytes(encoded.pdfBase64);
    } catch {
      return {
        ok: false,
        code: 'INVALID_ARTIFACT_BASE64',
        message: `Embedded artifact ${encoded.id} contains invalid base64 data.`,
      };
    }

    if (pdfBytes.byteLength !== encoded.pdfByteLength || !hasValidPdfHeader(pdfBytes)) {
      return {
        ok: false,
        code: 'INVALID_ARTIFACT_BASE64',
        message: `Embedded artifact ${encoded.id} failed PDF header or byte-length verification.`,
      };
    }

    const { encoding: _encoding, pdfBase64: _pdfBase64, ...metadata } = encoded;
    void _encoding;
    void _pdfBase64;
    decodedArtifacts.push({
      ...metadata,
      pdfBytes,
    });
  }

  return {
    ok: true,
    envelope: validated.data,
    decodedArtifacts,
  };
}
