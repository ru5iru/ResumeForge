import type { ChangeEvent } from 'react';
import { Button } from '../ui';
import { triggerSampleResumeTxtDownload } from './sampleResumeTemplate';
import { MAX_TXT_FILE_BYTES, readLocalTxtFile } from './txtFileReader';

export interface TxtFileUploadProps {
  readonly disabled?: boolean | undefined;
  readonly loadedFilename?: string | null | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onLoaded: (text: string, filename: string) => void;
  readonly onError: (message: string) => void;
  readonly onDownloadSample?: (() => void) | undefined;
}

export function TxtFileUpload({
  disabled = false,
  loadedFilename = null,
  errorMessage = null,
  onLoaded,
  onError,
  onDownloadSample = triggerSampleResumeTxtDownload,
}: TxtFileUploadProps) {
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset input value so selecting the same file again re-triggers onChange
    event.target.value = '';
    if (!file) {
      return;
    }

    const result = await readLocalTxtFile(file);
    if (result.ok) {
      onLoaded(result.text, result.filename);
    } else {
      onError(result.message);
    }
  }

  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="txt-resume-upload" className="text-sm font-medium text-text">
          Upload a plain-text (.txt) file
        </label>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={onDownloadSample}
        >
          Download sample .txt
        </Button>
      </div>
      <input
        id="txt-resume-upload"
        type="file"
        accept=".txt,text/plain"
        disabled={disabled}
        onChange={(event) => void handleFileChange(event)}
        className="block w-full text-sm text-text-secondary file:mr-3 file:h-8 file:cursor-pointer file:rounded-sm file:border file:border-border-strong file:bg-surface file:px-3 file:text-xs file:font-medium file:text-text file:shadow-sm hover:file:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      />
      <p className="rf-folio m-0">
        Max {Math.round(MAX_TXT_FILE_BYTES / 1024)} KiB · Plain-text (.txt) files. Need a starting
        format? Download the sample .txt, edit your details locally, and upload or drop it below.
      </p>
      <div className="rounded-sm border border-border bg-surface-muted px-3 py-2 text-xs text-text-secondary">
        <strong className="font-medium text-text">Have a PDF or Word resume?</strong> Open your
        document, press Ctrl+A (or Cmd+A on Mac) to select everything, copy it (Ctrl+C or Cmd+C),
        and paste it into the box below.
      </div>
      {loadedFilename ? (
        <p role="status" className="m-0 text-xs font-medium text-success">
          Loaded local file: {loadedFilename}
        </p>
      ) : null}
      {errorMessage ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
