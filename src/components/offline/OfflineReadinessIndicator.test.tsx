import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OfflineReadinessIndicator } from './OfflineReadinessIndicator';
import { evaluateOfflineReadinessView } from './offlineReadinessModel';

describe('OfflineReadinessIndicator & offlineReadinessModel (RF-140)', () => {
  it('says the compiler was never downloaded when offline before setup, without claiming a lost connection', () => {
    const view = evaluateOfflineReadinessView({
      isOnline: false,
      precacheStatus: 'idle',
      completedAssets: 0,
      totalAssets: 2,
      offlineReady: false,
    });

    expect(view.networkLabel).toBe('Offline');
    expect(view.compilerOfflineAvailable).toBe(false);
    expect(view.editingAvailable).toBe(true);
    expect(view.showRetry).toBe(true);
    expect(view.headline).toContain('compiler not downloaded');
    expect(view.detail).toContain('has not been downloaded');
    expect(view.detail).not.toContain('connection was lost');
    expect(view.detail).toContain('editing and local saves still work');

    const html = renderToStaticMarkup(
      <OfflineReadinessIndicator
        snapshot={{
          isOnline: false,
          precacheStatus: 'failed',
          completedAssets: 1,
          totalAssets: 2,
          offlineReady: false,
        }}
        onRetrySetup={() => undefined}
      />,
    );

    expect(html).toContain('data-online="false"');
    expect(html).toContain('data-offline-ready="false"');
    expect(html).toContain('data-editing-available="true"');
    expect(html).toContain('Retry offline setup');
  });

  it('keeps the lost-connection wording when a download was under way or had failed', () => {
    for (const precacheStatus of ['caching', 'failed'] as const) {
      const view = evaluateOfflineReadinessView({
        isOnline: false,
        precacheStatus,
        completedAssets: 1,
        totalAssets: 2,
        offlineReady: false,
      });
      expect(view.headline).toContain('compiler setup incomplete');
      expect(view.detail).toContain('connection was lost before compiler assets finished caching');
      expect(view.actionLabel).toBe('Retry offline setup');
    }
  });

  it('distinguishes online status from verified offline readiness and hides retry once ready', () => {
    const onlineNotReady = evaluateOfflineReadinessView({
      isOnline: true,
      precacheStatus: 'caching',
      completedAssets: 1,
      totalAssets: 2,
      offlineReady: false,
    });
    expect(onlineNotReady.networkLabel).toBe('Online');
    expect(onlineNotReady.compilerOfflineAvailable).toBe(false);
    expect(onlineNotReady.headline).toContain('(1/2)');

    const offlineReady = evaluateOfflineReadinessView({
      isOnline: false,
      precacheStatus: 'ready',
      completedAssets: 2,
      totalAssets: 2,
      offlineReady: true,
    });
    expect(offlineReady.networkLabel).toBe('Offline');
    expect(offlineReady.compilerOfflineAvailable).toBe(true);
    expect(offlineReady.showRetry).toBe(false);
    expect(offlineReady.severity).toBe('ready');
  });

  it('reports Not available offline yet when online without cached assets (RF-187)', () => {
    const html = renderToStaticMarkup(
      <OfflineReadinessIndicator
        snapshot={{
          isOnline: true,
          precacheStatus: 'idle',
          completedAssets: 0,
          totalAssets: 0,
          offlineReady: false,
        }}
      />,
    );

    expect(html).toContain('Not available offline yet');
    expect(html).toContain('data-online="true"');
    expect(html).toContain('data-offline-ready="false"');
    expect(html).not.toContain('Offline ready');
    expect(html).not.toContain('compiler assets are cached');
  });

  it('renders ready state only when snapshot.offlineReady is true (RF-187)', () => {
    const html = renderToStaticMarkup(
      <OfflineReadinessIndicator
        snapshot={{
          isOnline: true,
          precacheStatus: 'ready',
          completedAssets: 2,
          totalAssets: 2,
          offlineReady: true,
        }}
      />,
    );

    expect(html).toContain('Offline ready');
    expect(html).toContain('data-offline-ready="true"');
  });
});
