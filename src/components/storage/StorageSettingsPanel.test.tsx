import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StorageSettingsPanel } from './StorageSettingsPanel';
import {
  canDeleteAllLocalData,
  DELETE_ALL_CONFIRMATION_PHRASE,
  describePersistenceState,
  describeQuotaEstimate,
  formatByteSize,
} from './storageSettingsModel';

describe('StorageSettingsPanel & storageSettingsModel (RF-136)', () => {
  it('handles unavailable StorageManager/persist APIs cleanly and formats byte sizes', () => {
    expect(formatByteSize(null)).toBe('Unavailable');
    expect(formatByteSize(512)).toBe('512 B');
    expect(formatByteSize(2048)).toBe('2.0 KiB');
    expect(formatByteSize(5 * 1024 * 1024)).toBe('5.00 MiB');

    expect(describeQuotaEstimate(null)).toContain('unavailable');
    expect(
      describeQuotaEstimate({
        supported: false,
        usageBytes: null,
        quotaBytes: null,
        percentUsed: null,
      }),
    ).toContain('unavailable');

    expect(
      describeQuotaEstimate({
        supported: true,
        usageBytes: 1024 * 1024,
        quotaBytes: 10 * 1024 * 1024,
        percentUsed: 10,
      }),
    ).toContain('1.00 MiB used of 10.00 MiB (10% used)');

    expect(describePersistenceState(null, false)).toContain('unavailable');
    expect(describePersistenceState(true, true)).toContain('Persistent storage granted');
  });

  it('requires both confirmation checkbox and exact DELETE ALL phrase before allowing delete', () => {
    expect(canDeleteAllLocalData('', false)).toBe(false);
    expect(canDeleteAllLocalData(DELETE_ALL_CONFIRMATION_PHRASE, false)).toBe(false);
    expect(canDeleteAllLocalData('delete', true)).toBe(false);
    expect(canDeleteAllLocalData(' delete all ', true)).toBe(true);
    expect(canDeleteAllLocalData(DELETE_ALL_CONFIRMATION_PHRASE, true)).toBe(true);
  });

  it('renders unavailable API guidance and disables persist and delete buttons appropriately', () => {
    const html = renderToStaticMarkup(
      <StorageSettingsPanel
        quotaEstimate={{
          supported: false,
          usageBytes: null,
          quotaBytes: null,
          percentUsed: null,
        }}
        persisted={null}
        persistApiSupported={false}
        onRefreshEstimate={() => undefined}
        onRequestPersist={() => undefined}
        onDeleteAllLocalData={() => undefined}
      />,
    );

    expect(html).toContain('data-slot="storage-settings-panel"');
    expect(html).toContain('StorageManager estimate API is unavailable');
    expect(html).toContain('persistent storage API is unavailable');
    expect(html).toMatch(/disabled=""[^>]*>Request persistent storage<\/button>/);
    expect(html).toMatch(/disabled=""[^>]*>Delete all local data<\/button>/);
  });
});
