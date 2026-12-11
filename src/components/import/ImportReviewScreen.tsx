import { Button, Field, Input, SplitPane, Textarea } from '../ui';
import type { ImportReviewState, ReviewDecision, ReviewedItem } from './reviewModel';

export interface ImportReviewScreenProps {
  readonly state: ImportReviewState;
  readonly committing?: boolean | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly onChangeState: (next: ImportReviewState) => void;
  readonly onAcceptUnambiguous: () => void;
  readonly onCommit: () => void;
  readonly onBack: () => void;
}

function formatLineRange(item: ReviewedItem<unknown>): string {
  if (!item.lineRange) {
    return 'No exact source line';
  }
  return item.lineRange.startLine === item.lineRange.endLine
    ? `Line ${item.lineRange.startLine}`
    : `Lines ${item.lineRange.startLine}-${item.lineRange.endLine}`;
}

function DecisionControls({
  decision,
  label,
  disabled,
  onSelect,
}: {
  readonly decision: ReviewDecision;
  readonly label: string;
  readonly disabled: boolean;
  readonly onSelect: (decision: ReviewDecision) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant={decision === 'accepted' ? 'primary' : 'secondary'}
        size="sm"
        disabled={disabled}
        aria-label={`Accept ${label}`}
        onClick={() => onSelect('accepted')}
      >
        {decision === 'accepted' ? 'Accepted' : 'Accept'}
      </Button>
      <Button
        variant={decision === 'rejected' ? 'danger' : 'ghost'}
        size="sm"
        disabled={disabled}
        aria-label={`Reject ${label}`}
        onClick={() => onSelect('rejected')}
      >
        {decision === 'rejected' ? 'Rejected' : 'Reject'}
      </Button>
    </div>
  );
}

export function ImportReviewScreen({
  state,
  committing = false,
  errorMessage = null,
  onChangeState,
  onAcceptUnambiguous,
  onCommit,
  onBack,
}: ImportReviewScreenProps) {
  const { report } = state;

  function updateItemList<T>(
    list: ReadonlyArray<ReviewedItem<T>>,
    index: number,
    decision: ReviewDecision,
  ): ReadonlyArray<ReviewedItem<T>> {
    return list.map((item, idx) => (idx === index ? { ...item, decision } : item));
  }

  return (
    <section aria-labelledby="import-review-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="import-review-heading" className="m-0 text-xl font-medium text-text">
            Review parsed candidates
          </h2>
          <p className="mt-1 mb-0 text-sm text-text-secondary">
            Accept, edit, or reject each candidate below. Ambiguous fields are never applied
            automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" disabled={committing} onClick={onAcceptUnambiguous}>
            Accept unambiguous fields
          </Button>
          <Button variant="ghost" size="sm" disabled={committing} onClick={onBack}>
            Back to raw text
          </Button>
        </div>
      </div>

      {report.warnings.length > 0 ? (
        <div
          role="alert"
          className="rounded-sm border border-warning/40 bg-warning-bg p-4 text-xs text-text"
        >
          <p className="mt-0 mb-2 font-medium text-warning">
            Parser review notes ({report.warnings.length})
          </p>
          <ul className="m-0 list-disc space-y-1 pl-4 text-text-secondary">
            {report.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <SplitPane
        primaryLabel="Parsed candidate fields for review"
        secondaryLabel="Original raw source text"
        primary={
          <div className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5 shadow-sm">
            <Field id="review-resume-title" label="New resume title">
              {(controlProps) => (
                <Input
                  value={state.title}
                  disabled={committing}
                  onChange={(e) => onChangeState({ ...state, title: e.target.value })}
                  {...controlProps}
                />
              )}
            </Field>

            {/* Contact scalar fields */}
            {(
              [
                ['fullName', state.fullName],
                ['email', state.email],
                ['phone', state.phone],
                ['location', state.location],
              ] as const
            ).map(([key, item]) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-sm border border-border bg-surface-muted/50 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-baseline gap-2 text-xs text-text">
                    <strong className="font-medium">{item.label}</strong>
                    <span className="rf-folio">{formatLineRange(item)}</span>
                    {item.ambiguous ? (
                      <span className="text-warning">Needs review (ambiguous)</span>
                    ) : null}
                  </span>
                  <DecisionControls
                    decision={item.decision}
                    label={item.label}
                    disabled={committing}
                    onSelect={(decision) =>
                      onChangeState({
                        ...state,
                        [key]: { ...item, decision },
                      })
                    }
                  />
                </div>
                <Input
                  aria-label={`Edit ${item.label}`}
                  value={item.value}
                  disabled={committing}
                  onChange={(e) =>
                    onChangeState({
                      ...state,
                      [key]: { ...item, value: e.target.value },
                    })
                  }
                />
              </div>
            ))}

            {/* Contact links */}
            {state.links.length > 0 ? (
              <div className="space-y-2">
                <h3 className="m-0 text-sm font-medium text-text">Links</h3>
                {state.links.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted/50 p-3 text-xs"
                  >
                    <span className="flex flex-wrap items-baseline gap-2 text-text">
                      <strong className="font-medium">{item.label}</strong>
                      <span className="break-all text-text-secondary">{item.value}</span>
                      <span className="rf-folio">{formatLineRange(item)}</span>
                    </span>
                    <DecisionControls
                      decision={item.decision}
                      label={`${item.label} (${item.value})`}
                      disabled={committing}
                      onSelect={(decision) =>
                        onChangeState({
                          ...state,
                          links: updateItemList(state.links, idx, decision),
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {/* Summary */}
            {state.summary ? (
              <div className="flex flex-col gap-2 rounded-sm border border-border bg-surface-muted/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-baseline gap-2 text-xs text-text">
                    <strong className="font-medium">Summary</strong>
                    <span className="rf-folio">{formatLineRange(state.summary)}</span>
                  </span>
                  <DecisionControls
                    decision={state.summary.decision}
                    label="Summary"
                    disabled={committing}
                    onSelect={(decision) =>
                      onChangeState({
                        ...state,
                        summary: state.summary ? { ...state.summary, decision } : null,
                      })
                    }
                  />
                </div>
                <Textarea
                  aria-label="Edit Summary"
                  rows={3}
                  value={state.summary.value}
                  disabled={committing}
                  onChange={(e) =>
                    onChangeState({
                      ...state,
                      summary: state.summary ? { ...state.summary, value: e.target.value } : null,
                    })
                  }
                />
              </div>
            ) : null}

            {/* Section candidate summaries */}
            {(
              [
                ['Experience', 'experience', state.experience],
                ['Education', 'education', state.education],
                ['Skills', 'skills', state.skills],
                ['Projects', 'projects', state.projects],
                ['Certifications', 'certifications', state.certifications],
                ['Achievements', 'achievements', state.achievements],
                ['Languages', 'languages', state.languages],
                ['Publications', 'publications', state.publications],
                ['Custom sections', 'customSections', state.customSections],
              ] as const
            ).map(([heading, key, items]) =>
              items.length > 0 ? (
                <div key={key} className="space-y-2">
                  <h3 className="m-0 text-sm font-medium text-text">{heading}</h3>
                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted/50 p-3 text-xs"
                    >
                      <span className="flex flex-wrap items-baseline gap-2 text-text">
                        <strong className="font-medium">{item.label}</strong>
                        <span className="rf-folio">{formatLineRange(item)}</span>
                        {item.ambiguous ? (
                          <span className="text-warning">Needs review (ambiguous)</span>
                        ) : null}
                      </span>
                      <DecisionControls
                        decision={item.decision}
                        label={item.label}
                        disabled={committing}
                        onSelect={(decision) =>
                          onChangeState({
                            ...state,
                            [key]: updateItemList(
                              items as ReadonlyArray<ReviewedItem<unknown>>,
                              idx,
                              decision,
                            ),
                          } as ImportReviewState)
                        }
                      />
                    </div>
                  ))}
                </div>
              ) : null,
            )}

            {/* Unparsed lines explicitly visible */}
            {report.unparsedLines.length > 0 ? (
              <div className="rounded-sm border border-dashed border-border-strong bg-surface-muted/60 p-3 text-xs">
                <p className="mt-0 mb-2 font-medium text-text">
                  Unparsed lines retained for manual entry ({report.unparsedLines.length})
                </p>
                <ul className="m-0 list-none space-y-1 p-0 font-mono text-text-muted tabular-nums">
                  {report.unparsedLines.map((line) => (
                    <li key={line.lineNumber}>
                      L{line.lineNumber}: {line.raw}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Explicit raw-text retention opt-in */}
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={state.retainRawText}
                disabled={committing}
                onChange={(e) => onChangeState({ ...state, retainRawText: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span>Keep original raw import text as a hidden reference section</span>
            </label>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
              >
                {errorMessage}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="primary" loading={committing} onClick={onCommit}>
                Create resume from approved fields
              </Button>
            </div>
          </div>
        }
        secondary={
          <div className="rounded-md border border-border bg-surface p-5 shadow-sm">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h3 className="m-0 text-sm font-medium text-text">Original source text</h3>
              <span className="rf-folio">{report.document.lines.length} lines</span>
            </div>
            <ol
              aria-label="Original source lines"
              className="m-0 max-h-[34rem] list-none overflow-auto rounded-sm border border-border bg-surface-muted/60 p-3 font-mono text-xs leading-relaxed text-text tabular-nums"
            >
              {report.document.lines.map((line) => (
                <li key={line.lineNumber} className="flex gap-3 whitespace-pre-wrap break-words">
                  <span className="w-8 shrink-0 select-none text-right text-text-muted">
                    {line.lineNumber}
                  </span>
                  <span>{line.raw || ' '}</span>
                </li>
              ))}
            </ol>
          </div>
        }
      />
    </section>
  );
}
