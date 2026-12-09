import type { CompiledPreviewArtifact, CompileTargetKey } from '../../modules/compiler';

export type PreviewFreshness = 'none' | 'current' | 'outdated';

export type CompileUiStatus = 'idle' | 'compiling' | 'succeeded' | 'failed' | 'cancelled';

export const OUTDATED_PREVIEW_BANNER_MESSAGE =
  'Preview is outdated — recompile to match your latest edits before exporting.';

/**
 * Evaluates whether the last-successful compiled PDF artifact still matches
 * the active resume revision, template, template version, and source hash.
 */
export function evaluatePreviewFreshness(
  artifact: CompiledPreviewArtifact | null,
  expectedTarget: CompileTargetKey,
): PreviewFreshness {
  if (!artifact) {
    return 'none';
  }
  const matches =
    artifact.resumeId === expectedTarget.resumeId &&
    artifact.revision === expectedTarget.revision &&
    artifact.templateId === expectedTarget.templateId &&
    artifact.templateVersion === expectedTarget.templateVersion &&
    artifact.sourceHash === expectedTarget.sourceHash;

  return matches ? 'current' : 'outdated';
}

/**
 * Hard export guard: PDF export is permitted ONLY when a non-empty compiled
 * artifact matches the active source/revision/template and no compile is running.
 */
export function canExportCompiledPdf(
  artifact: CompiledPreviewArtifact | null,
  expectedTarget: CompileTargetKey,
  compileStatus: CompileUiStatus,
): boolean {
  if (compileStatus === 'compiling' || !artifact || artifact.pdf.byteLength === 0) {
    return false;
  }
  return evaluatePreviewFreshness(artifact, expectedTarget) === 'current';
}

export function getPreviewStatusLabel(
  compileStatus: CompileUiStatus,
  freshness: PreviewFreshness,
): string {
  if (compileStatus === 'compiling') {
    return 'Compiling PDF…';
  }
  if (compileStatus === 'failed') {
    return freshness === 'outdated'
      ? 'Compile failed (showing last successful preview)'
      : 'Compile failed';
  }
  if (compileStatus === 'cancelled') {
    return freshness === 'outdated'
      ? 'Compile cancelled (showing last successful preview)'
      : 'Compile cancelled';
  }
  if (freshness === 'current') {
    return 'Preview up to date';
  }
  if (freshness === 'outdated') {
    return 'Preview outdated';
  }
  return 'Ready to compile';
}
