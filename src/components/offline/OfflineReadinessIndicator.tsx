import { Button, cn } from '../ui';
import {
  evaluateOfflineReadinessView,
  type OfflineReadinessSnapshot,
} from './offlineReadinessModel';

export interface OfflineReadinessIndicatorProps {
  readonly snapshot: OfflineReadinessSnapshot;
  readonly onRetrySetup?: () => void;
}

const SEVERITY_DOT_CLASSES: Record<string, string> = {
  ready: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-danger',
  info: 'bg-info',
};

export function OfflineReadinessIndicator({
  snapshot,
  onRetrySetup,
}: OfflineReadinessIndicatorProps) {
  const view = evaluateOfflineReadinessView(snapshot);
  const dotClass = SEVERITY_DOT_CLASSES[view.severity] ?? 'bg-info';

  return (
    <div
      role="status"
      aria-live="polite"
      data-slot="offline-readiness-indicator"
      data-online={snapshot.isOnline ? 'true' : 'false'}
      data-offline-ready={view.compilerOfflineAvailable ? 'true' : 'false'}
      data-editing-available="true"
      data-severity={view.severity}
      className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-xs', dotClass)} />
          <span className="rf-folio">{view.networkLabel}</span>
          <span aria-hidden="true" className="text-border-strong">
            ·
          </span>
          <strong className="text-sm font-medium text-text">{view.headline}</strong>
        </div>
        {view.showRetry && onRetrySetup ? (
          <Button variant="secondary" size="sm" onClick={onRetrySetup}>
            Retry offline setup
          </Button>
        ) : null}
      </div>
      <p className="m-0 text-xs text-text-secondary">{view.detail}</p>
    </div>
  );
}
