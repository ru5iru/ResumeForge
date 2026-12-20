import { useCallback, useEffect, useState } from 'react';
import {
  allowCompilerDownload,
  getOfflineSetupProgress,
  probeOfflineReadiness,
  startOfflineSetup,
  subscribeOfflineSetup,
  type ProbedOfflineReadiness,
} from '../../modules/offline';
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
 * Cache contents alone cannot say that a download is still running or failed, so live
 * setup progress overrides a probe result: readiness is never claimed mid-download
 * or after a failure, and the failure reason is surfaced.
 */
function mergeSetupProgress(probed: ProbedOfflineReadiness): OfflineReadinessSnapshot {
  const progress = getOfflineSetupProgress();
  if (progress && (progress.status === 'caching' || progress.status === 'failed')) {
    return {
      isOnline: probed.isOnline,
      precacheStatus: progress.status,
      completedAssets: progress.completedAssets,
      totalAssets: progress.totalAssets,
      downloadedBytes: progress.downloadedBytes,
      totalBytes: progress.totalBytes,
      offlineReady: false,
      errorMessage: progress.errorMessage,
    };
  }
  return {
    isOnline: probed.isOnline,
    precacheStatus: probed.precacheStatus,
    completedAssets: probed.completedAssets,
    totalAssets: probed.totalAssets,
    offlineReady: probed.offlineReady,
  };
}

/**
 * Derives live offline readiness from browser connectivity, active Service
 * Worker control, Cache Storage contents and the running compiler setup. Never
 * claims offline readiness before verification succeeds.
 */
export function useOfflineReadiness(): {
  readonly snapshot: OfflineReadinessSnapshot;
  readonly refresh: () => Promise<void>;
  readonly retrySetup: () => void;
} {
  const [snapshot, setSnapshot] = useState<OfflineReadinessSnapshot>(createInitialOfflineSnapshot);

  const refresh = useCallback(async () => {
    setSnapshot(mergeSetupProgress(await probeOfflineReadiness()));
  }, []);

  const retrySetup = useCallback(() => {
    allowCompilerDownload();
    void startOfflineSetup().then(() => refresh());
  }, [refresh]);

  useEffect(() => {
    let active = true;

    async function sync() {
      const probed = await probeOfflineReadiness();
      if (!active) return;
      setSnapshot(mergeSetupProgress(probed));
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
    const unsubscribeSetup = subscribeOfflineSetup(() => {
      void sync();
    });

    const sw =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : undefined;
    sw?.addEventListener?.('controllerchange', handleConnectivityChange);

    return () => {
      active = false;
      window.removeEventListener('online', handleConnectivityChange);
      window.removeEventListener('offline', handleConnectivityChange);
      unsubscribeSetup();
      sw?.removeEventListener?.('controllerchange', handleConnectivityChange);
    };
  }, []);

  return { snapshot, refresh, retrySetup };
}
