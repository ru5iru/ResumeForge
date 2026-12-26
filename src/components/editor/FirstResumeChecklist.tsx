import { useState } from 'react';
import type { EditorSectionId } from '../../modules/editor';
import { Button, cn } from '../ui';
import type { FirstResumeChecklistProgress, FirstResumeStep } from './firstResumeChecklistModel';

export interface FirstResumeChecklistProps {
  readonly progress: FirstResumeChecklistProgress;
  readonly onSelectStep: (step: FirstResumeStep) => void;
  readonly onDismiss: () => void;
}

/**
 * Slim Getting started strip (RF-303). It lives inside the editor toolbar card, so it adds no
 * extra row on wide screens. Phones show only a progress toggle until it is opened. The guidance
 * for the next step is kept for assistive technology and as a tooltip, not as a paragraph.
 */
export function FirstResumeChecklist({
  progress,
  onSelectStep,
  onDismiss,
}: FirstResumeChecklistProps) {
  const [expanded, setExpanded] = useState(false);
  const allDone = progress.nextStep === null;

  return (
    <section
      aria-label="Getting started checklist"
      data-slot="first-resume-checklist"
      data-completed-count={progress.completedCount}
      className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:border-l sm:border-border sm:pl-3"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="rf-interactive inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm border-0 bg-transparent px-1 text-xs font-medium text-text sm:pointer-events-none sm:min-h-0 sm:px-0"
      >
        <span>Getting started</span>
        <span data-slot="checklist-progress" className="rf-folio tabular-nums">
          {progress.completedCount} of {progress.totalCount} complete
        </span>
        <span aria-hidden="true" className="text-[10px] leading-none sm:hidden">
          {expanded ? '▲' : '▼'}
        </span>
      </button>

      <div
        className={cn(
          'min-w-0 flex-wrap items-center gap-1.5',
          expanded ? 'flex' : 'hidden sm:flex',
        )}
      >
        <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {progress.steps.map((step) => {
            const isNext = progress.nextStep?.id === step.id;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  data-checklist-step={step.id}
                  data-step-complete={step.completed ? 'true' : 'false'}
                  {...(isNext ? { title: step.guidance } : {})}
                  onClick={() => onSelectStep(step)}
                  className={cn(
                    'rf-interactive inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-sm border px-2 text-xs font-medium sm:min-h-6 sm:px-1.5',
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
        <Button
          variant="ghost"
          size="sm"
          aria-label="Hide checklist"
          className="sm:h-6 sm:px-1.5"
          onClick={onDismiss}
        >
          Hide
        </Button>
      </div>

      <p data-slot="checklist-next-step" className="sr-only">
        {progress.nextStep
          ? `Next step (${progress.nextStep.label}): ${progress.nextStep.guidance}`
          : allDone
            ? 'All 5 steps complete — your first resume is ready to share.'
            : ''}
      </p>
    </section>
  );
}

export type FirstResumeJumpHandler = (section: EditorSectionId) => void;

/** Shown in place of the checklist after "Hide", so the guidance can always be brought back. */
export function ChecklistReopenButton({ onReopen }: { readonly onReopen: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      data-slot="first-resume-checklist-reopen"
      className="sm:h-6 sm:px-1.5"
      onClick={onReopen}
    >
      Show getting started
    </Button>
  );
}
