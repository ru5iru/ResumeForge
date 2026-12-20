import type { StorageManagerLike } from './quotaRecovery';

export const BACKUP_REMINDER_DAYS = 30;
export const LAST_BACKUP_AT_KEY = 'resumeforge:lastBackupAt';
export const BACKUP_REMINDER_DISMISSED_KEY = 'resumeforge:backupReminderDismissedAt';
export const PERSIST_REQUESTED_KEY = 'resumeforge:persistRequested';

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveLocalStorage(storage?: KeyValueStorageLike | null): KeyValueStorageLike | null {
  if (storage !== undefined) {
    return storage;
  }
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadLastBackupAt(storage?: KeyValueStorageLike | null): string | null {
  const store = resolveLocalStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(LAST_BACKUP_AT_KEY);
    return raw && raw.trim().length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function recordBackupTimestamp(
  nowIso: string = new Date().toISOString(),
  storage?: KeyValueStorageLike | null,
): string {
  const store = resolveLocalStorage(storage);
  if (store) {
    try {
      store.setItem(LAST_BACKUP_AT_KEY, nowIso);
      store.removeItem(BACKUP_REMINDER_DISMISSED_KEY);
    } catch {
      // Ignore storage write failures (e.g. private browsing).
    }
  }
  return nowIso;
}

export function loadBackupReminderDismissedAt(storage?: KeyValueStorageLike | null): string | null {
  const store = resolveLocalStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(BACKUP_REMINDER_DISMISSED_KEY);
    return raw && raw.trim().length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function dismissBackupReminder(
  nowIso: string = new Date().toISOString(),
  storage?: KeyValueStorageLike | null,
): void {
  const store = resolveLocalStorage(storage);
  if (!store) return;
  try {
    store.setItem(BACKUP_REMINDER_DISMISSED_KEY, nowIso);
  } catch {
    // Ignore storage write failures.
  }
}

export interface BackupReminderDecision {
  readonly show: boolean;
  readonly reason: 'never' | 'stale' | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function evaluateBackupReminder(params: {
  readonly resumeCount: number;
  readonly lastBackupAt: string | null;
  readonly dismissedAt: string | null;
  readonly nowMs?: number;
}): BackupReminderDecision {
  if (params.resumeCount <= 0) {
    return { show: false, reason: null };
  }

  const nowMs = params.nowMs ?? Date.now();

  if (!params.lastBackupAt) {
    if (params.dismissedAt) {
      return { show: false, reason: null };
    }
    return { show: true, reason: 'never' };
  }

  const lastBackupMs = Date.parse(params.lastBackupAt);
  if (Number.isNaN(lastBackupMs)) {
    return params.dismissedAt ? { show: false, reason: null } : { show: true, reason: 'never' };
  }

  const ageDays = (nowMs - lastBackupMs) / MS_PER_DAY;
  if (ageDays < BACKUP_REMINDER_DAYS) {
    return { show: false, reason: null };
  }

  if (params.dismissedAt) {
    const dismissedMs = Date.parse(params.dismissedAt);
    if (!Number.isNaN(dismissedMs) && (nowMs - dismissedMs) / MS_PER_DAY < BACKUP_REMINDER_DAYS) {
      return { show: false, reason: null };
    }
  }

  return { show: true, reason: 'stale' };
}

export function describeBrowserStorageRisk(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  isStandalone: boolean = typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches,
): string {
  const isSafariOrIos =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Safari/i.test(userAgent) && !/Chrome|Chromium|Edg|Firefox|CriOS|FxiOS/i.test(userAgent));
  if (isSafariOrIos) {
    return isStandalone
      ? 'Safari and iOS can still remove local app data when device storage is low.'
      : 'Safari and iOS may clear browser storage after 7 days without use; install to Home Screen or export a backup.';
  }
  return 'Clearing browser site data or low disk space can remove local resumes.';
}

/**
 * Requests browser persistent storage once after a user's first successful save.
 * Returns `true`/`false` if persisted state was determined, or `null` if unsupported.
 */
export async function ensurePersistentStorageRequestedOnce(
  storageManager?: StorageManagerLike,
  storage?: KeyValueStorageLike | null,
): Promise<boolean | null> {
  const store = resolveLocalStorage(storage);
  const alreadyRequested = (() => {
    if (!store) return false;
    try {
      return store.getItem(PERSIST_REQUESTED_KEY) === '1';
    } catch {
      return false;
    }
  })();

  if (alreadyRequested) {
    return null;
  }

  if (store) {
    try {
      store.setItem(PERSIST_REQUESTED_KEY, '1');
    } catch {
      // Ignore storage errors.
    }
  }

  const mgr =
    storageManager ??
    (typeof navigator !== 'undefined'
      ? (navigator.storage as StorageManagerLike | undefined)
      : undefined);
  if (!mgr || typeof mgr.persist !== 'function') {
    return null;
  }
  try {
    return await mgr.persist();
  } catch {
    return null;
  }
}
