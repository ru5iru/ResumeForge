import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { probeOfflineReadiness } from '../../modules/offline';
import { BlockedStorageNotice } from './BlockedStorageNotice';

describe('RF-222: BlockedStorageNotice and offline readiness guard', () => {
  it('renders plain-language private-browsing explanation and browser steps with no technical jargon', () => {
    const html = renderToStaticMarkup(<BlockedStorageNotice />);

    expect(html).toContain('Saving is turned off in this browser');
    expect(html).toContain('private or incognito window');
    expect(html).toContain('Chrome or Edge');
    expect(html).toContain('Firefox');
    expect(html).toContain('Safari');
    expect(html).toContain('Download starter resume (.txt)');
    expect(html).not.toMatch(/IndexedDB|Dexie|migrate/i);
  });

  it('never reports offlineReady when browser storage is unavailable', async () => {
    const result = await probeOfflineReadiness({
      isOnline: true,
      storageAvailable: false,
      serviceWorker: { controller: {} },
      caches: {
        keys: async () => ['resumeforge-shell-v1', 'resumeforge-compiler-v1'],
        open: async () => ({ keys: async () => ['entry'] }),
      },
    });

    expect(result.offlineReady).toBe(false);
    expect(result.precacheStatus).toBe('idle');
  });
});
