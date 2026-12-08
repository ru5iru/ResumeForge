import type { PartialDate } from '../core';
import { extractDateRangeFromText } from './dateExtractor';
import type { NormalizedLine, SourceLineRange } from './normalize';

export interface ParsedBulletCandidate {
  readonly text: string;
  readonly lineRange: SourceLineRange;
}

export interface ExperienceCandidate {
  readonly company: string;
  readonly role: string;
  readonly location?: string;
  readonly start?: PartialDate;
  readonly end?: PartialDate;
  readonly current: boolean;
  readonly bullets: ReadonlyArray<ParsedBulletCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly lineRange: SourceLineRange;
}

export interface ExperienceExtractionResult {
  readonly candidates: ReadonlyArray<ExperienceCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

const COMPANY_LABEL_PATTERN = /^(?:company|employer|organization)\s*:\s*(.+)$/i;
const ROLE_LABEL_PATTERN = /^(?:role|title|position)\s*:\s*(.+)$/i;
const LOCATION_LABEL_PATTERN = /^location\s*:\s*(.+)$/i;
const DATES_LABEL_PATTERN = /^(?:dates?|period|duration)\s*:\s*(.+)$/i;
const BULLET_LINE_PATTERN = /^[-*•◦▪‣]\s+(.+)$/;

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
 * Extracts experience block candidates from an Experience section's body lines.
 * Only populates company/role/location from explicit labels; unlabeled lines are retained
 * for review (never guessed) and bullets are preserved in exact source order.
 */
export function extractExperienceBlocks(
  bodyLines: ReadonlyArray<NormalizedLine>,
): ExperienceExtractionResult {
  const blocks = splitBlocksByBlankLines(bodyLines);
  const candidates: ExperienceCandidate[] = [];
  const globalUnparsed: NormalizedLine[] = [];
  const warnings: string[] = [];

  for (const block of blocks) {
    const firstLine = block[0];
    const lastLine = block[block.length - 1];
    if (!firstLine || !lastLine) {
      continue;
    }

    let company = '';
    let role = '';
    let location: string | undefined;
    let start: PartialDate | undefined;
    let end: PartialDate | undefined;
    let current = false;
    const bullets: ParsedBulletCandidate[] = [];
    const blockUnparsed: NormalizedLine[] = [];

    for (const line of block) {
      const bulletMatch = BULLET_LINE_PATTERN.exec(line.normalized);
      if (bulletMatch?.[1]) {
        bullets.push({
          text: bulletMatch[1].trim(),
          lineRange: { startLine: line.lineNumber, endLine: line.lineNumber },
        });
        continue;
      }

      const companyMatch = COMPANY_LABEL_PATTERN.exec(line.normalized);
      if (companyMatch?.[1]) {
        company = companyMatch[1].trim();
        continue;
      }

      const roleMatch = ROLE_LABEL_PATTERN.exec(line.normalized);
      if (roleMatch?.[1]) {
        role = roleMatch[1].trim();
        continue;
      }

      const locationMatch = LOCATION_LABEL_PATTERN.exec(line.normalized);
      if (locationMatch?.[1]) {
        location = locationMatch[1].trim();
        continue;
      }

      const datesMatch = DATES_LABEL_PATTERN.exec(line.normalized);
      if (datesMatch?.[1]) {
        const extracted = extractDateRangeFromText(datesMatch[1], line.lineNumber);
        if (extracted) {
          start = extracted.start;
          end = extracted.end;
          current = extracted.current;
          warnings.push(...extracted.warnings);
        } else {
          blockUnparsed.push(line);
          globalUnparsed.push(line);
          warnings.push(`Line ${line.lineNumber}: Could not parse Dates value; left for review.`);
        }
        continue;
      }

      // Standalone date-only line
      const standaloneDate = extractDateRangeFromText(line.normalized, line.lineNumber);
      if (standaloneDate && standaloneDate.rawMatched.trim() === line.normalized) {
        start = standaloneDate.start;
        end = standaloneDate.end;
        current = standaloneDate.current;
        warnings.push(...standaloneDate.warnings);
        continue;
      }

      // Unlabeled line: never guess company or role
      blockUnparsed.push(line);
      globalUnparsed.push(line);
    }

    if (company.length === 0 && role.length === 0 && blockUnparsed.length > 0) {
      warnings.push(
        `Lines ${firstLine.lineNumber}-${lastLine.lineNumber}: Experience block had no explicit Company/Role labels; left blank for manual review.`,
      );
    }

    candidates.push({
      company,
      role,
      ...(location !== undefined ? { location } : {}),
      ...(start !== undefined ? { start } : {}),
      ...(end !== undefined ? { end } : {}),
      current,
      bullets,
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
