import { isSafeContactUrl, type PartialDate } from '../core';
import { parsePartialDateToken } from './dateExtractor';
import type { NormalizedLine, SourceLineRange } from './normalize';

export interface CertificationCandidate {
  readonly name: string;
  readonly issuer?: string;
  readonly issued?: PartialDate;
  readonly expires?: PartialDate;
  readonly url?: string;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly lineRange: SourceLineRange;
}

export interface CertificationsExtractionResult {
  readonly candidates: ReadonlyArray<CertificationCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

export interface TextEntryCandidate {
  readonly text: string;
  readonly lineRange: SourceLineRange;
}

export interface SummaryCandidate {
  readonly text: string;
  readonly lineRange: SourceLineRange;
}

const CERT_NAME_PATTERN = /^(?:certification|name|title|credential)\s*:\s*(.+)$/i;
const CERT_ISSUER_PATTERN = /^(?:issuer|organization|authority|provider)\s*:\s*(.+)$/i;
const CERT_ISSUED_PATTERN = /^(?:issued|date|earned)\s*:\s*(.+)$/i;
const CERT_EXPIRES_PATTERN = /^(?:expires|expiry|expiration|valid\s+until)\s*:\s*(.+)$/i;
const CERT_URL_PATTERN = /^(?:url|link|credential\s+url|verify)\s*:\s*(.+)$/i;
const BULLET_PREFIX_PATTERN = /^[-*•◦▪‣]\s+/;

function splitBlocksByBlankLines(
  lines: ReadonlyArray<NormalizedLine>,
): ReadonlyArray<ReadonlyArray<NormalizedLine>> {
  const blocks: NormalizedLine[][] = [];
  let current: NormalizedLine[] = [];

  for (const line of lines) {
    if (line.isBlank) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) {
    blocks.push(current);
  }
  return blocks;
}

/**
 * Extracts certification candidates from explicit labels only.
 * Never guesses issuer or dates from unlabeled text; retains all unparsed lines for review.
 */
export function extractCertifications(
  bodyLines: ReadonlyArray<NormalizedLine>,
): CertificationsExtractionResult {
  const blocks = splitBlocksByBlankLines(bodyLines);
  const candidates: CertificationCandidate[] = [];
  const globalUnparsed: NormalizedLine[] = [];
  const warnings: string[] = [];

  for (const block of blocks) {
    const firstLine = block[0];
    const lastLine = block[block.length - 1];
    if (!firstLine || !lastLine) {
      continue;
    }

    let name = '';
    let issuer: string | undefined;
    let issued: PartialDate | undefined;
    let expires: PartialDate | undefined;
    let url: string | undefined;
    const blockUnparsed: NormalizedLine[] = [];

    for (const line of block) {
      const nameMatch = CERT_NAME_PATTERN.exec(line.normalized);
      if (nameMatch?.[1]) {
        name = nameMatch[1].trim();
        continue;
      }

      const issuerMatch = CERT_ISSUER_PATTERN.exec(line.normalized);
      if (issuerMatch?.[1]) {
        issuer = issuerMatch[1].trim();
        continue;
      }

      const issuedMatch = CERT_ISSUED_PATTERN.exec(line.normalized);
      if (issuedMatch?.[1]) {
        const parsed = parsePartialDateToken(issuedMatch[1]);
        if (parsed.ok) {
          issued = parsed.value;
        } else {
          blockUnparsed.push(line);
          globalUnparsed.push(line);
          warnings.push(`Line ${line.lineNumber}: ${parsed.warning}`);
        }
        continue;
      }

      const expiresMatch = CERT_EXPIRES_PATTERN.exec(line.normalized);
      if (expiresMatch?.[1]) {
        const parsed = parsePartialDateToken(expiresMatch[1]);
        if (parsed.ok) {
          expires = parsed.value;
        } else {
          blockUnparsed.push(line);
          globalUnparsed.push(line);
          warnings.push(`Line ${line.lineNumber}: ${parsed.warning}`);
        }
        continue;
      }

      const urlMatch = CERT_URL_PATTERN.exec(line.normalized);
      if (urlMatch?.[1]) {
        const candidateUrl = urlMatch[1].trim();
        if (isSafeContactUrl(candidateUrl)) {
          url = candidateUrl;
        } else {
          blockUnparsed.push(line);
          globalUnparsed.push(line);
          warnings.push(
            `Line ${line.lineNumber}: Rejected unsafe or malformed certification URL; left for review.`,
          );
        }
        continue;
      }

      // Unlabeled line: never guess certification name, issuer, or date
      blockUnparsed.push(line);
      globalUnparsed.push(line);
    }

    if (name.length === 0 && blockUnparsed.length > 0) {
      warnings.push(
        `Lines ${firstLine.lineNumber}-${lastLine.lineNumber}: Certification block had no explicit Name/Certification label; no issuer/date guessed and lines retained for review.`,
      );
    }

    candidates.push({
      name,
      ...(issuer !== undefined ? { issuer } : {}),
      ...(issued !== undefined ? { issued } : {}),
      ...(expires !== undefined ? { expires } : {}),
      ...(url !== undefined ? { url } : {}),
      unparsedLines: blockUnparsed,
      lineRange: {
        startLine: firstLine.lineNumber,
        endLine: lastLine.lineNumber,
      },
    });
  }

  return {
    candidates,
    unparsedLines: globalUnparsed,
    warnings,
  };
}

/**
 * Extracts ordered plain-text list entries for optional sections
 * (achievements, languages, publications, and unknown custom sections).
 */
export function extractOptionalListEntries(
  bodyLines: ReadonlyArray<NormalizedLine>,
): ReadonlyArray<TextEntryCandidate> {
  const entries: TextEntryCandidate[] = [];
  for (const line of bodyLines) {
    if (line.isBlank) {
      continue;
    }
    const text = line.normalized.replace(BULLET_PREFIX_PATTERN, '').trim();
    if (text.length > 0) {
      entries.push({
        text,
        lineRange: { startLine: line.lineNumber, endLine: line.lineNumber },
      });
    }
  }
  return entries;
}

/**
 * Extracts a summary text candidate from a Summary section's non-blank lines.
 */
export function extractSummaryCandidate(
  bodyLines: ReadonlyArray<NormalizedLine>,
): SummaryCandidate | null {
  const nonBlank = bodyLines.filter((line) => !line.isBlank);
  const first = nonBlank[0];
  const last = nonBlank[nonBlank.length - 1];
  if (!first || !last) {
    return null;
  }
  return {
    text: nonBlank.map((line) => line.normalized).join('\n'),
    lineRange: {
      startLine: first.lineNumber,
      endLine: last.lineNumber,
    },
  };
}
