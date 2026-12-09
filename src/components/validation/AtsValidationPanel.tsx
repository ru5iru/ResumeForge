import { useState } from 'react';
import type { AggregatedValidationReport } from '../../modules/validation';
import { formatOverallStatusHeading, formatValidationStatusLabel } from './validationPanelModel';

export interface AtsValidationPanelProps {
  readonly aggregated: AggregatedValidationReport | null;
  readonly defaultShowExtractedText?: boolean;
}

export function AtsValidationPanel({
  aggregated,
  defaultShowExtractedText = true,
}: AtsValidationPanelProps) {
  const [showExtractedText, setShowExtractedText] = useState(defaultShowExtractedText);

  if (!aggregated) {
    return (
      <section
        className="rf-validation-panel"
        aria-label="ATS technical readability report"
        data-slot="ats-validation-panel"
      >
        <p className="rf-validation-empty">
          Compile a PDF to run local ATS technical readability checks and inspect extracted text
          order.
        </p>
      </section>
    );
  }

  const { report, checks, statusCounts, extractedText, disclaimer } = aggregated;

  return (
    <section
      className="rf-validation-panel"
      aria-label="ATS technical readability report"
      data-slot="ats-validation-panel"
      data-overall-status={report.overallStatus}
      data-rules-version={report.rulesVersion}
    >
      <header className="rf-validation-header">
        <div>
          <h2 className="rf-validation-title">
            {formatOverallStatusHeading(report.overallStatus)}
          </h2>
          <p className="rf-validation-meta">
            Rules v{report.rulesVersion} · Mode: {report.sourceMode} · Pass: {statusCounts.pass} ·
            Warn: {statusCounts.warn} · Fail: {statusCounts.fail} · Not assessed:{' '}
            {statusCounts.not_assessed}
          </p>
        </div>
        <button
          type="button"
          className="rf-button rf-button-secondary"
          aria-expanded={showExtractedText}
          onClick={() => setShowExtractedText((prev) => !prev)}
        >
          {showExtractedText ? 'Hide extracted text' : 'Inspect extracted text'}
        </button>
      </header>

      <p className="rf-validation-disclaimer" role="note" data-slot="ats-validation-disclaimer">
        {disclaimer}
      </p>

      <ul className="rf-validation-checks" data-slot="ats-validation-checks">
        {checks.map((check) => (
          <li
            key={check.ruleResult.ruleId}
            className="rf-validation-check-item"
            data-rule-id={check.ruleResult.ruleId}
            data-status={check.ruleResult.status}
          >
            <div className="rf-validation-check-header">
              <strong>{check.title}</strong>
              <span className="rf-validation-badge">
                {formatValidationStatusLabel(check.ruleResult.status)}
              </span>
            </div>
            <p className="rf-validation-check-message">{check.ruleResult.message}</p>
            <dl className="rf-validation-check-details">
              <div>
                <dt>Evidence</dt>
                <dd>{check.evidence}</dd>
              </div>
              <div>
                <dt>Limitation</dt>
                <dd>{check.limitation}</dd>
              </div>
              <div>
                <dt>Corrective action</dt>
                <dd>{check.correctiveAction}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      {showExtractedText && extractedText ? (
        <div
          className="rf-extracted-text-inspector"
          data-slot="ats-extracted-text-inspector"
          aria-label="Extracted PDF text in reading order"
        >
          <h3>Extracted text order ({extractedText.pageCount} page(s))</h3>
          <ol className="rf-extracted-pages-list">
            {extractedText.pages.map((page) => (
              <li key={page.pageNumber} data-page-number={page.pageNumber}>
                <h4>Page {page.pageNumber}</h4>
                <pre className="rf-extracted-page-text">{page.text}</pre>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
