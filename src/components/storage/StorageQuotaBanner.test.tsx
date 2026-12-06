import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { createAutosaveService } from '../../modules/storage/autosaveService';
import {
  buildEmergencyResumeExport,
  getStorageQuotaEstimate,
  requestPersistentStorage,
} from '../../modules/storage/quotaRecovery';
import { mapStorageError } from '../../modules/storage/resumeRepository';
import { StorageQuotaBanner } from './StorageQuotaBanner';

describe('quota failure handling and StorageQuotaBanner', () => {
  it('keeps unsaved edits in memory, emits no saved status, and builds an emergency JSON export on quota failure', async () => {
    const baseDoc = createEmptyResumeDocument('Staff Engineer Resume');
    const unsavedDoc = {
      ...baseDoc,
      summary: 'Critical unsaved edits preserved during quota failure.',
    };

    const failingRepo = {
      async update() {
        return {
          ok: false as const,
          error: mapStorageError({ name: 'QuotaExceededError' }),
        };
      },
    };

    const service = createAutosaveService({
      resumeId: baseDoc.id,
      initialRevision: 1,
      debounceMs: 10,
      repository: failingRepo,
    });

    service.schedule({ summary: unsavedDoc.summary });
    const result = await service.flush();

    expect(result?.ok).toBe(false);
    expect(service.getState().status).toBe('error');
    expect(service.getState().status).not.toBe('saved');
    expect(service.getState().error?.kind).toBe('quota');
    expect(service.getState().hasPendingChanges).toBe(true);

    // Emergency export serializes in-memory document without touching IndexedDB
    const exported = buildEmergencyResumeExport(unsavedDoc, 'quota_recovery');
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    expect(exported.value.filename).toBe('staff-engineer-resume-emergency-backup.json');
    expect(exported.value.json).toContain('Critical unsaved edits preserved during quota failure.');
    expect(exported.value.byteLength).toBeGreaterThan(0);

    // Banner renders alert + export/retry controls with no success status
    const html = renderToStaticMarkup(
      <StorageQuotaBanner
        error={service.getState().error}
        quotaEstimate={{
          supported: true,
          usageBytes: 50 * 1024 * 1024,
          quotaBytes: 50 * 1024 * 1024,
          percentUsed: 100,
        }}
        onExportBackup={vi.fn()}
        onRetrySave={vi.fn()}
      />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('Local browser storage is full');
    expect(html).toContain('preserved in memory');
    expect(html).toContain('Export JSON backup');
    expect(html).toContain('Retry save');
    expect(html).toContain('50.0 MB of 50.0 MB (100%)');
    expect(html).not.toContain('role="status"');
    service.dispose();
  });

  it('renders nothing when there is no quota/storage error', () => {
    expect(
      renderToStaticMarkup(
        <StorageQuotaBanner error={null} onExportBackup={vi.fn()} onRetrySave={vi.fn()} />,
      ),
    ).toBe('');

    expect(
      renderToStaticMarkup(
        <StorageQuotaBanner
          error={{ kind: 'conflict', message: 'Conflict', currentRevision: 2 }}
          onExportBackup={vi.fn()}
          onRetrySave={vi.fn()}
        />,
      ),
    ).toBe('');
  });

  it('handles storage quota estimation and persistent storage requests safely across environments', async () => {
    const supported = await getStorageQuotaEstimate({
      estimate: async () => ({ usage: 5 * 1024 * 1024, quota: 100 * 1024 * 1024 }),
    });
    expect(supported).toEqual({
      supported: true,
      usageBytes: 5 * 1024 * 1024,
      quotaBytes: 100 * 1024 * 1024,
      percentUsed: 5,
    });

    const unsupported = await getStorageQuotaEstimate({});
    expect(unsupported.supported).toBe(false);

    expect(await requestPersistentStorage({ persist: async () => true })).toBe(true);
    expect(await requestPersistentStorage({})).toBe(false);
  });
});
