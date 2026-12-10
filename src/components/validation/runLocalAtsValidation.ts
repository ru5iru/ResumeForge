import { computeSha256Hex, type CompiledPreviewArtifact } from '../../modules/compiler';
import type { ResumeDocument, Sha256Hex, SourceMode } from '../../modules/core';
import {
  aggregateValidationReport,
  extractPdfTextByPage,
  type AggregatedValidationReport,
} from '../../modules/validation';

export interface RunLocalAtsValidationInput {
  readonly resume: ResumeDocument;
  readonly artifact: CompiledPreviewArtifact;
  readonly sourceMode: SourceMode;
}

/**
 * Runs deterministic browser-local PDF text extraction and ATS technical readability
 * checks against a compiled PDF artifact. Never claims universal ATS compatibility.
 */
export async function runLocalAtsValidation(
  input: RunLocalAtsValidationInput,
): Promise<AggregatedValidationReport> {
  const [pdfHash, extractionResult] = await Promise.all([
    computeSha256Hex(input.artifact.pdf),
    extractPdfTextByPage(input.artifact.pdf),
  ]);

  return aggregateValidationReport({
    resume: input.resume,
    pdfHash: pdfHash as Sha256Hex,
    sourceMode: input.sourceMode,
    extractionResult,
    fontEmbeddingInspectionSupported: false,
  });
}
