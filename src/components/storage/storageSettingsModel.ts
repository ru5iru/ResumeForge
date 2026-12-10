import type { StorageQuotaEstimate } from '../../modules/storage';

export const DELETE_ALL_CONFIRMATION_PHRASE = 'DELETE ALL';

export function formatByteSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return 'Unavailable';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const kib = bytes / 1024;
  if (kib < 1024) {
    return `${kib.toFixed(1)} KiB`;
  }
  const mib = kib / 1024;
  if (mib < 1024) {
    return `${mib.toFixed(2)} MiB`;
  }
  return `${(mib / 1024).toFixed(2)} GiB`;
}

export function describeQuotaEstimate(estimate: StorageQuotaEstimate | null): string {
  if (!estimate || !estimate.supported) {
    return 'Browser StorageManager estimate API is unavailable in this environment.';
  }
  const used = formatByteSize(estimate.usageBytes);
  const quota = formatByteSize(estimate.quotaBytes);
  const pct = estimate.percentUsed !== null ? ` (${Math.round(estimate.percentUsed)}% used)` : '';
  return `${used} used of ${quota}${pct}`;
}

export function describePersistenceState(persisted: boolean | null, supported: boolean): string {
  if (!supported) {
    return 'Browser persistent storage API is unavailable in this environment.';
  }
  if (persisted === true) {
    return 'Persistent storage granted — browser will avoid evicting local resumes under storage pressure.';
  }
  if (persisted === false) {
    return 'Best-effort storage active — request persistent storage to reduce browser eviction risk.';
  }
  return 'Persistent storage status unknown.';
}

/**
 * Two-factor destructive confirmation guard: deleting all local data requires
 * BOTH checking the acknowledgment box AND typing "DELETE ALL".
 */
export function canDeleteAllLocalData(typedPhrase: string, checkboxChecked: boolean): boolean {
  return (
    checkboxChecked === true && typedPhrase.trim().toUpperCase() === DELETE_ALL_CONFIRMATION_PHRASE
  );
}
