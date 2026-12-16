import type { EditorSectionId } from '../../modules/editor';
import { Button, cn } from '../ui';
import type { FirstResumeChecklistProgress, FirstResumeStep } from './firstResumeChecklistModel';

export interface FirstResumeChecklistProps {
  readonly progress: FirstResumeChecklistProgress;
  readonly creatingSample?: boolean;
  readonly onSelectStep: (step: FirstResumeStep) => void;
  readonly onTrySampleResume?: () => void;
  readonly onDismiss: () => void;
}

export function FirstResumeChecklist({
  progress,
  creatingSample = false,
  onSelectStep,
  onTrySampleResume,
  onDismiss,
}: FirstResumeChecklistProps) {
  return (
    <section
      aria-label="Getting started checklist"
      data-slot="first-resume-checklist"
      data-completed-count={progress.completedCount}
      className="flex flex-col gap-1.5 rounded-md border border-border bg-surface px-3 py-2 shadow-sm sm:px-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-xs font-medium text-text">Getting started checklist</h2>
          <span
            data-slot="checklist-progress"
            className="rf-folio text-xs text-text-secondary tabular-nums"
          >
            {progress.completedCount} of {progress.totalCount} complete
          </span>
          <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {progress.steps.map((step) => {
              const isNext = progress.nextStep?.id === step.id;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    data-checklist-step={step.id}
                    data-step-complete={step.completed ? 'true' : 'false'}
                    onClick={() => onSelectStep(step)}
                    className={cn(
                      'rf-interactive inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium sm:min-h-7 sm:px-2 sm:py-0.5',
                      step.completed
                        ? 'border-success/40 bg-success-bg text-success'
                        : isNext
                          ? 'border-accent bg-accent-subtle text-accent'
                          : 'border-border bg-surface-muted text-text-secondary hover:text-text',
                    )}
                  >
                    <span aria-hidden="true">{step.completed ? '✓' : '○'}</span>
                    <span>{step.label}</span>
                    <span className="sr-only">
                      {step.completed ? ' (completed)' : isNext ? ' (next step)' : ' (pending)'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {onTrySampleResume ? (
            <Button
              variant="secondary"
              size="sm"
              loading={creatingSample}
              onClick={onTrySampleResume}
            >
              Try a sample resume
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Hide checklist
          </Button>
        </div>
      </div>

      <p data-slot="checklist-next-step" className="m-0 text-xs text-text-secondary">
        {progress.nextStep
          ? `Next step (${progress.nextStep.label}): ${progress.nextStep.guidance}`
          : 'All 5 steps complete — your first resume is ready to share.'}
      </p>
    </section>
  );
}

export type FirstResumeJumpHandler = (section: EditorSectionId) => void;
