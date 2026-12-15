import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { SettingsWorkspace } from '../../components/storage';
import { checkStorageHealth, type StorageHealthResult } from '../../modules/storage';
import { usePageTitle } from '../usePageTitle';

export function SettingsPage() {
  usePageTitle('Settings');
  const location = useLocation();
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('simulateError') === '1') {
    throw new Error('Simulated render failure for synthetic-pii@example.invalid (555-0199)');
  }

  const [storageHealth, setStorageHealth] = useState<StorageHealthResult | null>(null);

  useEffect(() => {
    let active = true;
    void checkStorageHealth().then((result) => {
      if (active) setStorageHealth(result);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      aria-labelledby="settings-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="settings-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Settings
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Manage local browser backups, offline readiness, persistent storage, and clear-data
        controls. No data leaves your browser.
      </p>
      <div className="flex items-center gap-2 rounded-sm border border-border bg-surface-muted/60 px-4 py-3 text-sm">
        <span
          aria-hidden="true"
          className={
            storageHealth === null
              ? 'h-2 w-2 shrink-0 rounded-xs bg-text-muted'
              : storageHealth.ok
                ? 'h-2 w-2 shrink-0 rounded-xs bg-success'
                : 'h-2 w-2 shrink-0 rounded-xs bg-danger'
          }
        />
        <p role="status" className="m-0 text-text tabular-nums">
          {storageHealth === null
            ? 'Checking local browser storage…'
            : storageHealth.ok
              ? 'Local browser storage ready'
              : `Storage unavailable: ${storageHealth.message}`}
        </p>
      </div>
      <SettingsWorkspace />
    </section>
  );
}
