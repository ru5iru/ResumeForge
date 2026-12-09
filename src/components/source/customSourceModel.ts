import {
  isSourceOverrideDiverged,
  nowUtcTimestamp,
  sourceOverrideSchema,
  type ResumeDocument,
  type Sha256Hex,
  type SourceMode,
  type SourceOverride,
} from '../../modules/core';

export interface CustomSourceWorkspaceState {
  readonly mode: SourceMode;
  readonly generatedSource: string;
  readonly generatedSourceHash: Sha256Hex;
  readonly override: SourceOverride | null;
  readonly activeSource: string;
  readonly diverged: boolean;
}

/**
 * Purely resolves the active LaTeX source mode and divergence status without
 * mutating the structured `ResumeDocument`.
 */
export function resolveSourceWorkspaceState(
  resume: ResumeDocument,
  generatedSource: string,
  generatedSourceHash: Sha256Hex,
  override: SourceOverride | null,
): CustomSourceWorkspaceState {
  if (!override) {
    return {
      mode: 'generated',
      generatedSource,
      generatedSourceHash,
      override: null,
      activeSource: generatedSource,
      diverged: false,
    };
  }

  return {
    mode: 'custom',
    generatedSource,
    generatedSourceHash,
    override,
    activeSource: override.source,
    diverged: isSourceOverrideDiverged(override, resume.revision, generatedSourceHash),
  };
}

/**
 * Creates a validated detached `SourceOverride` from arbitrary TeX source while
 * anchoring it to the current structured `resume.revision` and `baseGeneratedHash`.
 */
export function createCustomSourceOverride(
  resume: ResumeDocument,
  customSource: string,
  baseGeneratedHash: Sha256Hex,
): SourceOverride {
  return sourceOverrideSchema.parse({
    resumeId: resume.id,
    mode: 'custom',
    detached: true,
    source: customSource,
    baseRevision: resume.revision,
    baseHash: baseGeneratedHash,
    updatedAt: nowUtcTimestamp(),
  });
}
