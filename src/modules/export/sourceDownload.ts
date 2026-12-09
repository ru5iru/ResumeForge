export interface DownloadableFileArtifact {
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  readonly byteLength: number;
}

export interface BrowserDownloadDeps {
  readonly createObjectURL: (blob: Blob) => string;
  readonly revokeObjectURL: (url: string) => void;
  readonly clickLink: (href: string, downloadFilename: string) => void;
}

const MAX_BASE_FILENAME_LENGTH = 64;
const WINDOWS_RESERVED_NAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

/**
 * Produces a cross-platform safe filename stem free of path traversal,
 * control characters, reserved Windows device names, and forbidden symbols.
 */
export function sanitizeDownloadBaseName(rawTitle: string, fallback = 'resume'): string {
  const cleaned = rawTitle
    .normalize('NFKC')
    .replace(/[\p{Cc}]/gu, '')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\.\.+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, MAX_BASE_FILENAME_LENGTH)
    .replace(/[.-]+$/g, '');

  if (cleaned.length === 0) {
    return fallback;
  }
  if (WINDOWS_RESERVED_NAMES.has(cleaned.toLowerCase())) {
    return `${cleaned}-file`;
  }
  return cleaned;
}

/**
 * Builds an exact UTF-8 `.tex` download artifact whose bytes match the active
 * editor source verbatim (no BOM, no line-ending rewriting, no trimming).
 */
export function buildTexDownloadArtifact(
  source: string,
  resumeTitle: string,
): DownloadableFileArtifact {
  const bytes = new TextEncoder().encode(source);
  const stem = sanitizeDownloadBaseName(resumeTitle);
  return {
    filename: `${stem}.tex`,
    mimeType: 'application/x-tex;charset=utf-8',
    bytes,
    byteLength: bytes.byteLength,
  };
}

function createDefaultBrowserDownloadDeps(): BrowserDownloadDeps {
  return {
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    clickLink: (href, downloadFilename) => {
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = downloadFilename;
      anchor.rel = 'noopener';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
      }
    },
  };
}

/**
 * Triggers a local browser download for an in-memory file artifact and revokes
 * the object URL immediately in a `finally` block.
 */
export function triggerBrowserFileDownload(
  artifact: DownloadableFileArtifact,
  deps?: BrowserDownloadDeps,
): void {
  const resolvedDeps = deps ?? createDefaultBrowserDownloadDeps();
  const copy = new Uint8Array(artifact.bytes.byteLength);
  copy.set(artifact.bytes);
  const blob = new Blob([copy.buffer], { type: artifact.mimeType });
  const objectUrl = resolvedDeps.createObjectURL(blob);
  try {
    resolvedDeps.clickLink(objectUrl, artifact.filename);
  } finally {
    resolvedDeps.revokeObjectURL(objectUrl);
  }
}
