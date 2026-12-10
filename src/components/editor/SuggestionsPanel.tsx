import type { ResumeDocument } from '../../modules/core';
import { analyzeResumeSuggestions } from './deterministicSuggestions';

export interface SuggestionsPanelProps {
  readonly document: ResumeDocument;
}

export function SuggestionsPanel({ document }: SuggestionsPanelProps) {
  const suggestions = analyzeResumeSuggestions(document);

  return (
    <section
      aria-labelledby="deterministic-suggestions-heading"
      data-slot="deterministic-suggestions-panel"
      className="mb-4 rounded-sm border border-border bg-surface-muted/60 p-4 text-xs"
    >
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 id="deterministic-suggestions-heading" className="m-0 text-xs font-medium text-text">
          Deterministic review notes ({suggestions.length})
        </h3>
        <span className="rf-folio">read-only</span>
      </div>
      <p className="mt-0 mb-2 text-xs text-text-muted">
        Read-only checks for duplicate bullets, date consistency, and bullet length. ResumeForge
        never rewrites your text or invents metrics.
      </p>
      {suggestions.length === 0 ? (
        <p className="m-0 text-text-secondary">No deterministic warnings found.</p>
      ) : (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-text">
          {suggestions.map((item) => (
            <li key={item.id} data-suggestion-kind={item.kind}>
              {item.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
