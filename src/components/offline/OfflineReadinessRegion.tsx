import { OfflineReadinessIndicator } from './OfflineReadinessIndicator';
import { useOfflineReadiness } from './useOfflineReadiness';

/** Offline readiness indicator with its probe; loaded after first paint (RF-308). */
export function OfflineReadinessRegion() {
  const { snapshot, retrySetup } = useOfflineReadiness();
  return <OfflineReadinessIndicator snapshot={snapshot} onRetrySetup={retrySetup} />;
}
