import { useState } from 'react';
import type { AggregatedValidationReport } from '../../modules/validation';
import { Button, cn } from '../ui';
import { formatOverallStatusHeading, formatValidationStatusLabel } from './validationPanelModel';

export interface AtsValidationPanelProps {
  readonly aggregated: AggregatedValidationReport | null;
  readonly defaultShowExtractedText?: boolean;
}

const STATUS_DOT_CLASSES: Record<string, string> = {
  pass: 'bg-success',
  warn: 'bg-warning',
  fail: 'bg-danger',
  not_assessed: 'bg-text-muted',
};

const STATUS_TEXT_CLASSES: Record<string, string> = {
  pass: 'text-success',
  warn: 'text-warning',
  fail: 'text-danger',
  not_assessed: 'text-text-muted',
};

export function AtsValidationPanel({
  aggregated,
  defaultShowExtractedText = true,
}: AtsValidationPanelProps) {
  const [showExtractedText, setShowExtractedText] = useState(defaultShowExtractedText);

  if (!aggregated) {
    return (
      <section
        aria-label="ATS technical readability report"
        data-slot="ats-validation-panel"
        className="rounded-md border border-border bg-surface p-6 shadow-sm"
      >
        <p className="m-0 text-sm text-text-secondary">
          Compile a PDF to run local ATS technical readability checks and inspect extracted text
          order.
        </p>
      </section>
    );
  }

  const { report, checks, statusCounts, extractedText, disclaimer } = aggregated;

  return (
    <section
      aria-label="ATS technical readability report"
      data-slot="ats-validation-panel"
      data-overall-status={report.overallStatus}
      data-rules-version={report.rulesVersion}
      className="flex flex-col gap-4 rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="m-0 text-base font-medium text-text">
            {formatOverallStatusHeading(report.overallStatus)}
          </h2>
          <p className="rf-folio mt-1 mb-0">
            Rules v{report.rulesVersion} · Mode: {report.sourceMode} · Pass: {statusCounts.pass} ·
            Warn: {statusCounts.warn} · Fail: {statusCounts.fail} · Not assessed:{' '}
            {statusCounts.not_assessed}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={showExtractedText}
          onClick={() => setShowExtractedText((prev) => !prev)}
        >
          {showExtractedText ? 'Hide extracted text' : 'Inspect extracted text'}
        </Button>
      </header>

      <p
        role="note"
        data-slot="ats-validation-disclaimer"
        className="m-0 rounded-sm border border-border bg-surface-muted/60 px-4 py-3 text-xs text-text-secondary"
      >
        {disclaimer}
      </p>

      <ul data-slot="ats-validation-checks" className="m-0 flex list-none flex-col gap-3 p-0">
        {checks.map((check) => {
          const status = check.ruleResult.status;
          return (
            <li
              key={check.ruleResult.ruleId}
              data-rule-id={check.ruleResult.ruleId}
              data-status={status}
              className="rounded-sm border border-border bg-surface-muted/40 p-4"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm font-medium text-text">{check.title}</strong>
                <span
                  className={cn(
                    'rf-folio inline-flex items-center gap-2 font-medium',
                    STATUS_TEXT_CLASSES[status] ?? 'text-text-muted',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-2 w-2 rounded-xs',
                      STATUS_DOT_CLASSES[status] ?? 'bg-text-muted',
                    )}
                  />
                  {formatValidationStatusLabel(status)}
                </span>
              </div>
              <p className="mt-0 mb-3 text-xs text-text-secondary">{check.ruleResult.message}</p>
              <dl className="m-0 grid grid-cols-1 gap-2 border-t border-border pt-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="font-medium text-text-muted">Evidence</dt>
                  <dd className="mt-1 ml-0 text-text-secondary">{check.evidence}</dd>
                </div>
                <div>
                  <dt className="font-medium text-text-muted">Limitation</dt>
                  <dd className="mt-1 ml-0 text-text-secondary">{check.limitation}</dd>
                </div>
                <div>
                  <dt className="font-medium text-text-muted">Corrective action</dt>
                  <dd className="mt-1 ml-0 text-text-secondary">{check.correctiveAction}</dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>

      {showExtractedText && extractedText ? (
        <div
          data-slot="ats-extracted-text-inspector"
          aria-label="Extracted PDF text in reading order"
          className="flex flex-col gap-3 border-t border-border pt-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="m-0 text-sm font-medium text-text">
              Extracted text order ({extractedText.pageCount} page(s))
            </h3>
            <span className="rf-folio">reading order</span>
          </div>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {extractedText.pages.map((page) => (
              <li
                key={page.pageNumber}
                data-page-number={page.pageNumber}
                className="rounded-sm border border-border bg-surface-muted/60 p-4"
              >
                <h4 className="rf-folio mt-0 mb-2">Page {page.pageNumber}</h4>
                <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-text">
                  {page.text}
                </pre>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
