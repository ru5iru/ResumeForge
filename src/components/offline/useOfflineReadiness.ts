import { useCallback, useEffect, useState } from 'react';
import { probeOfflineReadiness } from '../../modules/offline';
import type { OfflineReadinessSnapshot } from './offlineReadinessModel';

function createInitialOfflineSnapshot(): OfflineReadinessSnapshot {
  return {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    precacheStatus: 'idle',
    completedAssets: 0,
    totalAssets: 0,
    offlineReady: false,
  };
}

/**
 * Derives live offline readiness from browser connectivity, active Service
 * Worker control, and Cache Storage contents. Never claims offline readiness
 * before verification succeeds.
 */
export function useOfflineReadiness(): {
  readonly snapshot: OfflineReadinessSnapshot;
  readonly refresh: () => Promise<void>;
} {
  const [snapshot, setSnapshot] = useState<OfflineReadinessSnapshot>(createInitialOfflineSnapshot);

  const refresh = useCallback(async () => {
    const probed = await probeOfflineReadiness();
    setSnapshot({
      isOnline: probed.isOnline,
      precacheStatus: probed.precacheStatus,
      completedAssets: probed.completedAssets,
      totalAssets: probed.totalAssets,
      offlineReady: probed.offlineReady,
    });
  }, []);

  useEffect(() => {
    let active = true;

    async function sync() {
      const probed = await probeOfflineReadiness();
      if (!active) return;
      setSnapshot({
        isOnline: probed.isOnline,
        precacheStatus: probed.precacheStatus,
        completedAssets: probed.completedAssets,
        totalAssets: probed.totalAssets,
        offlineReady: probed.offlineReady,
      });
    }

    void sync();

    if (typeof window === 'undefined') {
      return () => {
        active = false;
      };
    }

    const handleConnectivityChange = () => {
      setSnapshot((prev) => ({
        ...prev,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : prev.isOnline,
      }));
      void sync();
    };

    window.addEventListener('online', handleConnectivityChange);
    window.addEventListener('offline', handleConnectivityChange);

    const sw =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : undefined;
    sw?.addEventListener?.('controllerchange', handleConnectivityChange);

    return () => {
      active = false;
      window.removeEventListener('online', handleConnectivityChange);
      window.removeEventListener('offline', handleConnectivityChange);
      sw?.removeEventListener?.('controllerchange', handleConnectivityChange);
    };
  }, []);

  return { snapshot, refresh };
}
