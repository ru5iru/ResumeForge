import type { DivergenceResolutionAction } from './divergenceGuardModel';

export interface SourceDivergenceGuardProps {
  readonly diverged: boolean;
  readonly reason?: 'structured-edit' | 'template-change';
  readonly onResolve: (action: DivergenceResolutionAction) => void;
}

export function SourceDivergenceGuard({
  diverged,
  reason = 'template-change',
  onResolve,
}: SourceDivergenceGuardProps) {
  if (!diverged) {
    return null;
  }

  const explanation =
    reason === 'template-change'
      ? 'Template or layout settings changed while custom LaTeX mode is active. Your custom source was preserved and will not be overwritten automatically.'
      : 'Structured resume fields changed while custom LaTeX mode is active. Your custom source was preserved and will not be overwritten automatically.';

  return (
    <div
      className="rf-divergence-guard"
      role="region"
      aria-label="Custom LaTeX divergence guard"
      data-slot="source-divergence-guard"
      data-reason={reason}
    >
      <p className="rf-divergence-guard-message">{explanation}</p>
      <div className="rf-divergence-guard-actions">
        <button
          type="button"
          className="rf-button rf-button-primary"
          onClick={() => onResolve('keep-custom')}
        >
          Keep custom source
        </button>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          onClick={() => onResolve('regenerate-custom')}
        >
          Regenerate into custom
        </button>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          onClick={() => onResolve('return-to-generated')}
        >
          Return to generated mode
        </button>
      </div>
    </div>
  );
}
