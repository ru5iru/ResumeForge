import {
  canExportCompiledPdf,
  type CompileUiStatus,
} from '../../components/preview/previewCompileModel';
import {
  hasValidPdfHeader,
  type CompiledPreviewArtifact,
  type CompileTargetKey,
} from '../compiler';
import type { StoredArtifactRecord } from '../storage';
import {
  buildDatedDownloadBaseName,
  sanitizeDownloadBaseName,
  triggerBrowserFileDownload,
  type BrowserDownloadDeps,
  type DownloadableFileArtifact,
} from './sourceDownload';

export type PdfDownloadErrorCode =
  'NO_PDF' | 'COMPILE_FAILED_OR_IN_PROGRESS' | 'STALE_ARTIFACT' | 'INVALID_PDF_HEADER';

export type PdfDownloadPreparationResult =
  | {
      readonly ok: true;
      readonly artifact: DownloadableFileArtifact;
      readonly isHistorical: boolean;
    }
  | {
      readonly ok: false;
      readonly code: PdfDownloadErrorCode;
      readonly message: string;
    };

export interface PrepareCurrentPdfDownloadInput {
  readonly resumeTitle: string;
  readonly expectedTarget: CompileTargetKey;
  readonly lastSuccessfulArtifact: CompiledPreviewArtifact | null;
  readonly compileStatus: CompileUiStatus;
  readonly date?: Date;
}

/**
 * Prepares the current compiled PDF for download ONLY when compilation succeeded,
 * bytes start with a valid `%PDF-` header, and the artifact matches the active
 * resume, revision, template, template version, and source hash.
 */
export function prepareCurrentPdfDownload(
  input: PrepareCurrentPdfDownloadInput,
): PdfDownloadPreparationResult {
  if (
    input.compileStatus === 'compiling' ||
    input.compileStatus === 'failed' ||
    input.compileStatus === 'cancelled'
  ) {
    return {
      ok: false,
      code: 'COMPILE_FAILED_OR_IN_PROGRESS',
      message:
        'Current PDF export is blocked because compilation is in progress, failed, or was cancelled.',
    };
  }

  if (!input.lastSuccessfulArtifact || input.lastSuccessfulArtifact.pdf.byteLength === 0) {
    return {
      ok: false,
      code: 'NO_PDF',
      message: 'No compiled PDF is available yet. Compile your resume first.',
    };
  }

  if (
    !canExportCompiledPdf(input.lastSuccessfulArtifact, input.expectedTarget, input.compileStatus)
  ) {
    return {
      ok: false,
      code: 'STALE_ARTIFACT',
      message:
        'Current PDF export is blocked because the compiled PDF is outdated. Recompile to match your active source, or explicitly select a saved historical version.',
    };
  }

  if (!hasValidPdfHeader(input.lastSuccessfulArtifact.pdf)) {
    return {
      ok: false,
      code: 'INVALID_PDF_HEADER',
      message: 'Compiled PDF bytes failed %PDF- header validation.',
    };
  }

  const bytes = input.lastSuccessfulArtifact.pdf.slice();
  return {
    ok: true,
    isHistorical: false,
    artifact: {
      filename: `${buildDatedDownloadBaseName(input.resumeTitle, input.date)}.pdf`,
      mimeType: 'application/pdf',
      bytes,
      byteLength: bytes.byteLength,
    },
  };
}

export interface PrepareHistoricalPdfDownloadInput {
  readonly resumeTitle: string;
  readonly historicalArtifact: StoredArtifactRecord;
}

/**
 * Prepares an explicitly user-selected historical PDF artifact for download.
 * Uses a revision-tagged filename so historical exports cannot be confused with current builds.
 */
export function prepareHistoricalPdfDownload(
  input: PrepareHistoricalPdfDownloadInput,
): PdfDownloadPreparationResult {
  const { pdfBytes, sourceRevision } = input.historicalArtifact;
  if (pdfBytes.byteLength === 0) {
    return {
      ok: false,
      code: 'NO_PDF',
      message: 'Selected historical version has no stored PDF bytes.',
    };
  }

  if (!hasValidPdfHeader(pdfBytes)) {
    return {
      ok: false,
      code: 'INVALID_PDF_HEADER',
      message: 'Selected historical PDF failed %PDF- header validation.',
    };
  }

  const bytes = pdfBytes.slice();
  return {
    ok: true,
    isHistorical: true,
    artifact: {
      filename: `${sanitizeDownloadBaseName(input.resumeTitle)}-rev-${sourceRevision}.pdf`,
      mimeType: 'application/pdf',
      bytes,
      byteLength: bytes.byteLength,
    },
  };
}

export function downloadCurrentPdf(
  input: PrepareCurrentPdfDownloadInput,
  deps?: BrowserDownloadDeps,
): PdfDownloadPreparationResult {
  const prepared = prepareCurrentPdfDownload(input);
  if (!prepared.ok) {
    return prepared;
  }
  triggerBrowserFileDownload(prepared.artifact, deps);
  return prepared;
}

export function downloadHistoricalPdf(
  input: PrepareHistoricalPdfDownloadInput,
  deps?: BrowserDownloadDeps,
): PdfDownloadPreparationResult {
  const prepared = prepareHistoricalPdfDownload(input);
  if (!prepared.ok) {
    return prepared;
  }
  triggerBrowserFileDownload(prepared.artifact, deps);
  return prepared;
}
