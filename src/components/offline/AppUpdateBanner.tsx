import { Button } from '../ui';
import type { AppUpdateSnapshot } from '../../modules/offline';

export interface AppUpdateBannerProps {
  readonly snapshot: AppUpdateSnapshot;
  readonly onApply: () => void;
  readonly onDismiss: () => void;
}

/**
 * Offers a waiting application version. It never reloads by itself: the person chooses when,
 * and the reload only happens after their edits are saved.
 */
export function AppUpdateBanner({ snapshot, onApply, onDismiss }: AppUpdateBannerProps) {
  if (snapshot.status === 'none' || snapshot.dismissed) return null;
  const applying = snapshot.status === 'applying';

  return (
    <div
      role="region"
      aria-label="Application update"
      data-slot="app-update-banner"
      className="border-b border-border bg-accent-subtle"
    >
      <div className="mx-auto flex w-full max-w-[1440px] min-[1800px]:max-w-[2240px] flex-wrap items-center justify-between gap-3 px-6 py-2 text-sm">
        <div role="status" aria-live="polite" className="min-w-0 flex-1">
          <p className="font-medium text-text">A new version of ResumeForge is ready.</p>
          <p className="text-text-secondary">
            {applying
              ? 'Saving your edits and updating…'
              : 'Your resumes stay on this device. Updating saves your edits first, then reloads the page.'}
          </p>
          {snapshot.message ? (
            <p role="alert" className="mt-1 text-danger">
              {snapshot.message}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={onApply} disabled={applying} data-slot="app-update-apply">
            {applying ? 'Updating…' : 'Update now'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={onDismiss}
            disabled={applying}
            data-slot="app-update-later"
          >
            Later
          </Button>
        </div>
      </div>
    </div>
  );
}
