import { describe, expect, it, vi } from 'vitest';
import {
  dismissBackupReminder,
  ensurePersistentStorageRequestedOnce,
  evaluateBackupReminder,
  loadBackupReminderDismissedAt,
  loadLastBackupAt,
  recordBackupTimestamp,
  type KeyValueStorageLike,
} from './dataSafetyNudges';

function createMemoryStorage(): KeyValueStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('RF-223: data-safety nudges', () => {
  it('shows backup reminder only when resumes exist and never backed up or older than 30 days', () => {
    const now = Date.parse('2026-12-14T12:00:00.000Z');

    // No resumes -> no reminder
    expect(
      evaluateBackupReminder({ resumeCount: 0, lastBackupAt: null, dismissedAt: null, nowMs: now }),
    ).toEqual({ show: false, reason: null });

    // Resumes exist + never backed up -> reminder shown
    expect(
      evaluateBackupReminder({ resumeCount: 1, lastBackupAt: null, dismissedAt: null, nowMs: now }),
    ).toEqual({ show: true, reason: 'never' });

    // Dismissed -> stays hidden
    expect(
      evaluateBackupReminder({
        resumeCount: 1,
        lastBackupAt: null,
        dismissedAt: '2026-12-14T11:00:00.000Z',
        nowMs: now,
      }),
    ).toEqual({ show: false, reason: null });

    // Recent backup (5 days ago) -> no reminder
    expect(
      evaluateBackupReminder({
        resumeCount: 1,
        lastBackupAt: '2026-12-09T12:00:00.000Z',
        dismissedAt: null,
        nowMs: now,
      }),
    ).toEqual({ show: false, reason: null });

    // Stale backup (35 days ago) -> reminder shown
    expect(
      evaluateBackupReminder({
        resumeCount: 1,
        lastBackupAt: '2026-11-09T12:00:00.000Z',
        dismissedAt: null,
        nowMs: now,
      }),
    ).toEqual({ show: true, reason: 'stale' });
  });

  it('persists lastBackupAt and dismissal in local key-value storage', () => {
    const store = createMemoryStorage();
    expect(loadLastBackupAt(store)).toBeNull();
    dismissBackupReminder('2026-12-14T00:00:00.000Z', store);
    expect(loadBackupReminderDismissedAt(store)).toBe('2026-12-14T00:00:00.000Z');

    recordBackupTimestamp('2026-12-14T01:00:00.000Z', store);
    expect(loadLastBackupAt(store)).toBe('2026-12-14T01:00:00.000Z');
    expect(loadBackupReminderDismissedAt(store)).toBeNull();
  });

  it('requests persistent storage only once after the first save', async () => {
    const store = createMemoryStorage();
    const persist = vi.fn().mockResolvedValue(true);
    const manager = { persist };

    expect(await ensurePersistentStorageRequestedOnce(manager, store)).toBe(true);
    expect(await ensurePersistentStorageRequestedOnce(manager, store)).toBeNull();
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
