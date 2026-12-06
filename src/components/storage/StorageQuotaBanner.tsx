import {
  isStorageRecoveryError,
  type StorageError,
  type StorageQuotaEstimate,
} from '../../modules/storage';
import { Button } from '../ui';

export interface StorageQuotaBannerProps {
  readonly error: StorageError | null;
  readonly quotaEstimate?: StorageQuotaEstimate | null | undefined;
  readonly retrying?: boolean | undefined;
  readonly onExportBackup: () => void;
  readonly onRetrySave: () => void;
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StorageQuotaBanner({
  error,
  quotaEstimate = null,
  retrying = false,
  onExportBackup,
  onRetrySave,
}: StorageQuotaBannerProps) {
  if (!error || !isStorageRecoveryError(error)) {
    return null;
  }

  const heading =
    error.kind === 'quota' ? 'Local browser storage is full' : 'Local storage save failed';

  return (
    <section
      role="alert"
      aria-live="assertive"
      className="rounded-md border border-danger bg-danger-bg p-4 text-sm text-text"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="m-0 text-base font-semibold text-danger">{heading}</h2>
          <p className="m-0 text-text">
            {error.message} Your current editor contents are still preserved in memory and have not
            been cleared.
          </p>
          {quotaEstimate?.supported &&
          quotaEstimate.usageBytes !== null &&
          quotaEstimate.quotaBytes !== null ? (
            <p className="m-0 text-xs text-text-muted">
              Estimated local usage: {formatMegabytes(quotaEstimate.usageBytes)} of{' '}
              {formatMegabytes(quotaEstimate.quotaBytes)}
              {quotaEstimate.percentUsed !== null ? ` (${quotaEstimate.percentUsed}%)` : ''}.
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={onExportBackup}>
            Export JSON backup
          </Button>
          <Button variant="secondary" size="sm" loading={retrying} onClick={onRetrySave}>
            Retry save
          </Button>
        </div>
      </div>
    </section>
  );
}
