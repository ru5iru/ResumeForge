import { nowUtcTimestamp, parseResumeDocument, type ResumeDocument } from '../core';
import type { StorageError, StorageResult } from './resumeRepository';

export interface StorageQuotaEstimate {
  readonly supported: boolean;
  readonly usageBytes: number | null;
  readonly quotaBytes: number | null;
  readonly percentUsed: number | null;
}

export interface StorageManagerLike {
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
  persist?: () => Promise<boolean>;
}

export interface EmergencyExportPayload {
  readonly schemaVersion: 1;
  readonly exportedAt: string;
  readonly reason: 'quota_recovery' | 'storage_recovery';
  readonly document: ResumeDocument;
}

export interface EmergencyExportArtifact {
  readonly filename: string;
  readonly json: string;
  readonly byteLength: number;
  readonly payload: EmergencyExportPayload;
}

export function isStorageRecoveryError(error: StorageError | null | undefined): boolean {
  return error?.kind === 'quota' || error?.kind === 'storage';
}

function resolveStorageManager(custom?: StorageManagerLike): StorageManagerLike | undefined {
  if (custom) {
    return custom;
  }
  if (typeof navigator !== 'undefined' && navigator.storage) {
    return navigator.storage;
  }
  return undefined;
}

export async function getStorageQuotaEstimate(
  customManager?: StorageManagerLike,
): Promise<StorageQuotaEstimate> {
  const manager = resolveStorageManager(customManager);
  if (!manager || typeof manager.estimate !== 'function') {
    return {
      supported: false,
      usageBytes: null,
      quotaBytes: null,
      percentUsed: null,
    };
  }

  try {
    const estimate = await manager.estimate();
    const usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
    const quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
    const percentUsed =
      usageBytes !== null && quotaBytes !== null && quotaBytes > 0
        ? Math.min(100, Math.round((usageBytes / quotaBytes) * 100))
        : null;

    return {
      supported: true,
      usageBytes,
      quotaBytes,
      percentUsed,
    };
  } catch {
    return {
      supported: false,
      usageBytes: null,
      quotaBytes: null,
      percentUsed: null,
    };
  }
}

export async function requestPersistentStorage(
  customManager?: StorageManagerLike,
): Promise<boolean> {
  const manager = resolveStorageManager(customManager);
  if (!manager || typeof manager.persist !== 'function') {
    return false;
  }
  try {
    return Boolean(await manager.persist());
  } catch {
    return false;
  }
}

function sanitizeFilenameSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug.length > 0 ? slug : 'resume';
}

/**
 * Serializes the current in-memory ResumeDocument into a standalone JSON recovery backup
 * without touching IndexedDB, allowing users to preserve edits when browser quota is exhausted.
 */
export function buildEmergencyResumeExport(
  document: ResumeDocument,
  reason: 'quota_recovery' | 'storage_recovery' = 'quota_recovery',
): StorageResult<EmergencyExportArtifact> {
  const parsed = parseResumeDocument(document);
  if (!parsed.ok) {
    return {
      ok: false,
      error: {
        kind: 'invalid',
        message: 'Resume document failed validation before emergency export.',
        ...(parsed.kind === 'invalid' ? { issues: parsed.issues } : {}),
      },
    };
  }

  const payload: EmergencyExportPayload = {
    schemaVersion: 1,
    exportedAt: nowUtcTimestamp(),
    reason,
    document: structuredClone(parsed.value),
  };

  const json = JSON.stringify(payload, null, 2);
  const byteLength = new TextEncoder().encode(json).byteLength;
  const filename = `${sanitizeFilenameSlug(parsed.value.title)}-emergency-backup.json`;

  return {
    ok: true,
    value: {
      filename,
      json,
      byteLength,
      payload,
    },
  };
}
