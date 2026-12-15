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

const ASCII_TRANSLITERATIONS: Readonly<Record<string, string>> = {
  ß: 'ss',
  Æ: 'AE',
  æ: 'ae',
  Œ: 'OE',
  œ: 'oe',
  Ø: 'O',
  ø: 'o',
  Ł: 'L',
  ł: 'l',
  Đ: 'D',
  đ: 'd',
};

/**
 * Produces an ASCII-only, cross-platform safe filename stem free of accents,
 * quotes, slashes, non-Latin scripts, emoji, control characters, path traversal,
 * and reserved Windows device names so browsers never fall back to `download`.
 */
export function sanitizeDownloadBaseName(rawTitle: string, fallback = 'resume'): string {
  const transliterated = rawTitle.replace(
    /[ßÆæŒœØøŁłĐđ]/g,
    (ch) => ASCII_TRANSLITERATIONS[ch] ?? '',
  );

  const cleaned = transliterated
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\p{Cc}]/gu, '')
    .replace(/\.\.+/g, ' ')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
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
 * Formats a local calendar date as `YYYY-MM-DD` for export file names.
 */
export function formatDownloadDateStamp(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Builds an ASCII-safe dated download stem (`<stem>-YYYY-MM-DD`), falling back
 * to `resume-YYYY-MM-DD` when the title has no ASCII letters or digits.
 */
export function buildDatedDownloadBaseName(
  rawTitle: string,
  date: Date = new Date(),
  fallback = 'resume',
): string {
  const stem = sanitizeDownloadBaseName(rawTitle, fallback);
  const stamp = formatDownloadDateStamp(date);
  if (stem.endsWith(`-${stamp}`)) {
    return stem;
  }
  return `${stem}-${stamp}`;
}

/**
 * Builds an exact UTF-8 `.tex` download artifact whose bytes match the active
 * editor source verbatim (no BOM, no line-ending rewriting, no trimming).
 */
export function buildTexDownloadArtifact(
  source: string,
  resumeTitle: string,
  date?: Date,
): DownloadableFileArtifact {
  const bytes = new TextEncoder().encode(source);
  const stem = buildDatedDownloadBaseName(resumeTitle, date);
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
