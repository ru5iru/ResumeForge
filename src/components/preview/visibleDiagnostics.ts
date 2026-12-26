import type { CompilerDiagnostic } from '../../modules/compiler/logParser';

/**
 * The unsupported-script alert above already explains the problem, so the same text is not
 * repeated in the diagnostics list while that alert is showing.
 */
export function visibleDiagnostics(
  diagnostics: readonly CompilerDiagnostic[],
  exportBlockedReason: string | null,
): readonly CompilerDiagnostic[] {
  if (!exportBlockedReason) return diagnostics;
  return diagnostics.filter((d) => !d.id.startsWith('busytex-unsupported-script-'));
}
