import { COMPILER_DOWNLOAD_SIZE_LABEL, type CompilerPrecacheStatus } from '../../modules/offline';

export interface OfflineReadinessSnapshot {
  readonly isOnline: boolean;
  readonly precacheStatus: CompilerPrecacheStatus;
  readonly completedAssets: number;
  readonly totalAssets: number;
  readonly downloadedBytes?: number | undefined;
  readonly totalBytes?: number | undefined;
  readonly offlineReady: boolean;
  readonly errorMessage?: string | undefined;
}

export interface OfflineReadinessView {
  readonly networkLabel: 'Online' | 'Offline';
  readonly headline: string;
  readonly detail: string;
  readonly editingAvailable: true;
  readonly compilerOfflineAvailable: boolean;
  readonly showRetry: boolean;
  /** Label for the setup button; only meaningful when `showRetry` is true. */
  readonly actionLabel: string;
  readonly severity: 'ready' | 'info' | 'warning';
}

/**
 * Separates browser network connectivity (`isOnline`) from verified local
 * compiler precache readiness (`offlineReady`). Network loss before setup
 * shows an honest compiler blocker while explicitly confirming local editing
 * continues to work.
 */
export function evaluateOfflineReadinessView(
  snapshot: OfflineReadinessSnapshot,
): OfflineReadinessView {
  const networkLabel = snapshot.isOnline ? 'Online' : 'Offline';

  if (snapshot.offlineReady) {
    return {
      networkLabel,
      headline: snapshot.isOnline ? 'Offline ready' : 'Working offline (ready)',
      detail:
        'Verified compiler assets are cached locally. Editing, PDF compilation, and local exports work without network access.',
      editingAvailable: true,
      compilerOfflineAvailable: true,
      showRetry: false,
      actionLabel: '',
      severity: 'ready',
    };
  }

  if (!snapshot.isOnline) {
    // Only claim a lost connection when a download was actually under way or had failed.
    if (snapshot.precacheStatus === 'idle') {
      return {
        networkLabel,
        headline: 'Offline — compiler not downloaded',
        detail: `The PDF compiler has not been downloaded to this device, so PDFs cannot be made offline yet. Structured resume editing and local saves still work; reconnect to download it once (${COMPILER_DOWNLOAD_SIZE_LABEL}).`,
        editingAvailable: true,
        compilerOfflineAvailable: false,
        showRetry: true,
        actionLabel: `Download compiler (${COMPILER_DOWNLOAD_SIZE_LABEL})`,
        severity: 'warning',
      };
    }
    return {
      networkLabel,
      headline: 'Offline — compiler setup incomplete',
      detail:
        'Network connection was lost before compiler assets finished caching. Structured resume editing and local saves still work; reconnect and retry to enable offline PDF compilation.',
      editingAvailable: true,
      compilerOfflineAvailable: false,
      showRetry: true,
      actionLabel: 'Retry offline setup',
      severity: 'warning',
    };
  }

  if (snapshot.precacheStatus === 'caching') {
    const hasBytes =
      typeof snapshot.totalBytes === 'number' &&
      snapshot.totalBytes > 0 &&
      typeof snapshot.downloadedBytes === 'number';
    const byteLabel = hasBytes
      ? ` · ${(snapshot.downloadedBytes! / (1024 * 1024)).toFixed(1)} / ${(snapshot.totalBytes! / (1024 * 1024)).toFixed(1)} MB`
      : '';
    return {
      networkLabel,
      headline: `Preparing offline compiler (${snapshot.completedAssets}/${snapshot.totalAssets}${byteLabel})`,
      detail:
        'Downloading and verifying local compiler assets. You can continue editing your resume while setup finishes.',
      editingAvailable: true,
      compilerOfflineAvailable: false,
      showRetry: false,
      actionLabel: '',
      severity: 'info',
    };
  }

  if (snapshot.precacheStatus === 'failed') {
    return {
      networkLabel,
      headline: 'Offline compiler setup failed',
      detail:
        snapshot.errorMessage ??
        'Compiler assets could not be verified for offline use. Editing still works; retry setup when ready.',
      editingAvailable: true,
      compilerOfflineAvailable: false,
      showRetry: true,
      actionLabel: 'Retry offline setup',
      severity: 'warning',
    };
  }

  return {
    networkLabel,
    headline: 'Not available offline yet',
    detail: `Editing works now. To compile PDFs offline, download the PDF compiler once (${COMPILER_DOWNLOAD_SIZE_LABEL}, and again only if it is updated). Nothing is downloaded until you ask.`,
    editingAvailable: true,
    compilerOfflineAvailable: false,
    showRetry: true,
    actionLabel: `Download compiler (${COMPILER_DOWNLOAD_SIZE_LABEL})`,
    severity: 'info',
  };
}
