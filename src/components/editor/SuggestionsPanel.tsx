import { useState } from 'react';
import type { ResumeDocument } from '../../modules/core';
import { analyzeResumeSuggestions } from './deterministicSuggestions';
import {
  dismissSuggestionId,
  loadDismissedSuggestionIds,
  restoreDismissedSuggestions,
} from './suggestionDismissals';

export interface SuggestionsPanelProps {
  readonly document: ResumeDocument;
}

export function SuggestionsPanel({ document }: SuggestionsPanelProps) {
  const [dismissedByResume, setDismissedByResume] = useState<{
    readonly resumeId: string;
    readonly ids: readonly string[];
  }>(() => ({
    resumeId: document.id,
    ids: loadDismissedSuggestionIds(document.id),
  }));

  const dismissedIds =
    dismissedByResume.resumeId === document.id
      ? dismissedByResume.ids
      : loadDismissedSuggestionIds(document.id);

  const allSuggestions = analyzeResumeSuggestions(document);
  const dismissedSet = new Set(dismissedIds);
  const visibleSuggestions = allSuggestions.filter((item) => !dismissedSet.has(item.id));
  const hiddenCount = allSuggestions.length - visibleSuggestions.length;

  function handleDismiss(suggestionId: string) {
    const next = dismissSuggestionId(document.id, suggestionId);
    setDismissedByResume({ resumeId: document.id, ids: next });
  }

  function handleRestoreAll() {
    restoreDismissedSuggestions(document.id);
    setDismissedByResume({ resumeId: document.id, ids: [] });
  }

  return (
    <section
      aria-labelledby="deterministic-suggestions-heading"
      data-slot="deterministic-suggestions-panel"
      className="mb-4 rounded-sm border border-border bg-surface-muted/60 p-4 text-xs"
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="deterministic-suggestions-heading" className="m-0 text-xs font-medium text-text">
          Review notes ({visibleSuggestions.length})
        </h3>
        <div className="flex items-center gap-2">
          {hiddenCount > 0 ? (
            <button
              type="button"
              onClick={handleRestoreAll}
              className="cursor-pointer rounded-xs border border-border bg-surface px-2 py-0.5 text-xs text-text-secondary hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              Restore {hiddenCount} dismissed
            </button>
          ) : null}
          <span className="rf-folio">read-only</span>
        </div>
      </div>
      <p className="mt-0 mb-2 text-xs text-text-muted">
        Advisory checks for duplicate bullets, date consistency, bullet length, punctuation, and
        tense. ResumeForge never rewrites your text, never invents metrics, and never blocks export.
      </p>
      {visibleSuggestions.length === 0 ? (
        <p className="m-0 text-text-secondary">No suggestions right now.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-text">
          {visibleSuggestions.map((item) => (
            <li
              key={item.id}
              data-suggestion-id={item.id}
              data-suggestion-kind={item.kind}
              className="flex items-start justify-between gap-2"
            >
              <span>• {item.message}</span>
              <button
                type="button"
                aria-label={`Dismiss suggestion: ${item.targetLabel}`}
                onClick={() => handleDismiss(item.id)}
                className="shrink-0 cursor-pointer rounded-xs border border-border bg-surface px-2 py-0.5 text-xs text-text-secondary hover:bg-hover-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              >
                Dismiss
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
