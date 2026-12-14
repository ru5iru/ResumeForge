import { triggerSampleResumeTxtDownload } from '../import';
import { Button } from '../ui';

export interface BlockedStorageNoticeProps {
  readonly onDownloadStarter?: (() => void) | undefined;
}

export function BlockedStorageNotice({
  onDownloadStarter = triggerSampleResumeTxtDownload,
}: BlockedStorageNoticeProps) {
  return (
    <section
      role="alert"
      data-slot="blocked-storage-notice"
      aria-labelledby="blocked-storage-heading"
      className="mb-6 rounded-md border border-danger/40 bg-danger-bg p-5 text-sm text-text shadow-sm"
    >
      <h2 id="blocked-storage-heading" className="mt-0 mb-2 text-base font-medium text-danger">
        Saving is turned off in this browser
      </h2>
      <p className="mt-0 mb-3 text-text-secondary">
        ResumeForge saves your resumes only on this device, and your browser is currently blocking
        site storage. This usually happens in a private or incognito window, or when cookies and
        site data are blocked in browser settings. Creating or saving resumes is disabled until
        storage is allowed.
      </p>
      <ul className="mt-0 mb-4 list-disc space-y-1 pl-5 text-xs text-text-secondary">
        <li>
          <strong className="font-medium text-text">Chrome or Edge:</strong> Open a regular window
          (not Incognito or InPrivate) and allow site data in Settings → Privacy and security → Site
          settings.
        </li>
        <li>
          <strong className="font-medium text-text">Firefox:</strong> Open a regular window (not
          Private Browsing) and allow cookies and site data in Settings → Privacy &amp; Security.
        </li>
        <li>
          <strong className="font-medium text-text">Safari:</strong> Turn off Private Browsing and
          make sure &ldquo;Block All Cookies&rdquo; is turned off in Settings → Privacy.
        </li>
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onDownloadStarter}>
          Download starter resume (.txt)
        </Button>
      </div>
    </section>
  );
}
