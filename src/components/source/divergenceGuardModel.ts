import {
  isSourceOverrideDiverged,
  nowUtcTimestamp,
  sourceOverrideSchema,
  type Sha256Hex,
  type SourceMode,
  type SourceOverride,
} from '../../modules/core';

export type DivergenceResolutionAction =
  'keep-custom' | 'regenerate-custom' | 'return-to-generated';

export interface TemplateChangeGuardResult {
  readonly requiresConfirmation: boolean;
  readonly activeSource: string;
  readonly preservedOverride: SourceOverride | null;
  readonly diverged: boolean;
}

/**
 * Evaluates a template or layout change against an active custom-source override.
 * When a custom override exists, a template change NEVER silently overwrites it;
 * the custom source remains active until the user explicitly resolves divergence.
 */
export function evaluateTemplateChangeGuard(
  override: SourceOverride | null,
  currentRevision: number,
  nextGeneratedSource: string,
  nextGeneratedHash: Sha256Hex,
): TemplateChangeGuardResult {
  if (!override) {
    return {
      requiresConfirmation: false,
      activeSource: nextGeneratedSource,
      preservedOverride: null,
      diverged: false,
    };
  }

  const diverged = isSourceOverrideDiverged(override, currentRevision, nextGeneratedHash);
  return {
    requiresConfirmation: true,
    activeSource: override.source,
    preservedOverride: override,
    diverged,
  };
}

export interface ResolveDivergenceInput {
  readonly currentRevision: number;
  readonly override: SourceOverride;
  readonly latestGeneratedSource: string;
  readonly latestGeneratedHash: Sha256Hex;
}

export interface DivergenceResolutionResult {
  readonly mode: SourceMode;
  readonly activeSource: string;
  readonly nextOverride: SourceOverride | null;
}

/**
 * Applies the user's explicit divergence choice:
 * - `keep-custom`: preserves custom TeX verbatim and acknowledges the new base revision/hash.
 * - `regenerate-custom`: replaces custom TeX with freshly generated TeX while staying in custom mode.
 * - `return-to-generated`: discards custom override and returns to deterministic generated mode.
 */
export function resolveDivergenceAction(
  action: DivergenceResolutionAction,
  input: ResolveDivergenceInput,
): DivergenceResolutionResult {
  if (action === 'return-to-generated') {
    return {
      mode: 'generated',
      activeSource: input.latestGeneratedSource,
      nextOverride: null,
    };
  }

  const nextSource =
    action === 'regenerate-custom' ? input.latestGeneratedSource : input.override.source;

  const nextOverride = sourceOverrideSchema.parse({
    resumeId: input.override.resumeId,
    mode: 'custom',
    detached: true,
    source: nextSource,
    baseRevision: input.currentRevision,
    baseHash: input.latestGeneratedHash,
    updatedAt: nowUtcTimestamp(),
  });

  return {
    mode: 'custom',
    activeSource: nextOverride.source,
    nextOverride,
  };
}
