import {
  evaluateOfflineReadinessView,
  type OfflineReadinessSnapshot,
} from './offlineReadinessModel';

export interface OfflineReadinessIndicatorProps {
  readonly snapshot: OfflineReadinessSnapshot;
  readonly onRetrySetup?: () => void;
}

export function OfflineReadinessIndicator({
  snapshot,
  onRetrySetup,
}: OfflineReadinessIndicatorProps) {
  const view = evaluateOfflineReadinessView(snapshot);

  return (
    <div
      className="rf-offline-readiness"
      role="status"
      aria-live="polite"
      data-slot="offline-readiness-indicator"
      data-online={snapshot.isOnline ? 'true' : 'false'}
      data-offline-ready={view.compilerOfflineAvailable ? 'true' : 'false'}
      data-editing-available="true"
      data-severity={view.severity}
    >
      <div className="rf-offline-readiness-header">
        <span className="rf-offline-network-pill">{view.networkLabel}</span>
        <strong className="rf-offline-headline">{view.headline}</strong>
      </div>
      <p className="rf-offline-detail">{view.detail}</p>
      {view.showRetry && onRetrySetup ? (
        <button type="button" className="rf-button rf-button-secondary" onClick={onRetrySetup}>
          Retry offline setup
        </button>
      ) : null}
    </div>
  );
}
