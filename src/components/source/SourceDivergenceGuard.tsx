import { Button } from '../ui';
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
      role="region"
      aria-label="Custom LaTeX divergence guard"
      data-slot="source-divergence-guard"
      data-reason={reason}
      className="flex flex-col gap-3 rounded-md border border-warning/40 bg-warning-bg p-4"
    >
      <p className="m-0 text-sm text-text">{explanation}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => onResolve('keep-custom')}>
          Keep custom source
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onResolve('regenerate-custom')}>
          Regenerate into custom
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onResolve('return-to-generated')}>
          Return to generated mode
        </Button>
      </div>
    </div>
  );
}
