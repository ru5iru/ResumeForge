import type { NormalizedLine, SourceLineRange } from './normalize';

export interface NameCandidate {
  readonly value: string;
  readonly label: string;
  readonly lineRange: SourceLineRange;
}

export interface NameExtractionResult {
  readonly candidates: ReadonlyArray<NameCandidate>;
  readonly reviewLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

// Explicit name labels only: "Name: ...", "Full Name: ...", "Candidate Name: ...", "Applicant Name: ..."
const EXPLICIT_NAME_LABEL_PATTERN =
  /^(full\s+name|candidate\s+name|applicant\s+name|name)\s*:\s*(.+)$/i;

const EMAIL_OR_URL_PATTERN = /@|https?:\/\/|www\./i;

/**
 * Extracts full-name candidates ONLY from explicitly labeled lines (e.g. "Name: Alex Example").
 * Unlabeled header lines are never guessed as names and are retained in `reviewLines` for review.
 */
export function extractLabeledName(
  headerLines: ReadonlyArray<NormalizedLine>,
): NameExtractionResult {
  const candidates: NameCandidate[] = [];
  const reviewLines: NormalizedLine[] = [];
  const warnings: string[] = [];

  for (const line of headerLines) {
    if (line.isBlank) {
      continue;
    }

    const match = EXPLICIT_NAME_LABEL_PATTERN.exec(line.normalized);
    if (!match?.[1] || !match[2]) {
      reviewLines.push(line);
      continue;
    }

    const label = match[1].trim();
    const value = match[2].trim();

    if (value.length === 0 || value.length > 160 || EMAIL_OR_URL_PATTERN.test(value)) {
      reviewLines.push(line);
      warnings.push(
        `Line ${line.lineNumber}: "${label}:" value is empty or looks like contact/link data; left for manual review.`,
      );
      continue;
    }

    candidates.push({
      value,
      label,
      lineRange: {
        startLine: line.lineNumber,
        endLine: line.lineNumber,
      },
    });
  }

  if (candidates.length === 0 && reviewLines.length > 0) {
    warnings.push(
      'No explicit Name label found; unlabeled header lines were left for manual review and not guessed.',
    );
  } else if (candidates.length > 1) {
    warnings.push(
      `Found ${candidates.length} explicit Name labels; all candidates were retained for review.`,
    );
  }

  return {
    candidates,
    reviewLines,
    warnings,
  };
}
