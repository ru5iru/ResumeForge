import type { PartialDate } from '../core';
import { extractDateRangeFromText } from './dateExtractor';
import type { NormalizedLine, SourceLineRange } from './normalize';

export interface EducationCandidate {
  readonly institution: string;
  readonly qualification: string;
  readonly field?: string;
  readonly grade?: string;
  readonly start?: PartialDate;
  readonly end?: PartialDate;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly lineRange: SourceLineRange;
}

export interface EducationExtractionResult {
  readonly candidates: ReadonlyArray<EducationCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

const INSTITUTION_LABEL_PATTERN = /^(?:institution|school|university|college)\s*:\s*(.+)$/i;
const QUALIFICATION_LABEL_PATTERN = /^(?:qualification|degree|program)\s*:\s*(.+)$/i;
const FIELD_LABEL_PATTERN = /^(?:field(?:\s+of\s+study)?|major|specialization)\s*:\s*(.+)$/i;
const GRADE_LABEL_PATTERN = /^(?:grade|gpa|result|honors)\s*:\s*(.+)$/i;
const DATES_LABEL_PATTERN = /^(?:dates?|period|years?|graduated)\s*:\s*(.+)$/i;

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
 * Extracts education block candidates from an Education section's body lines.
 * Only populates institution/qualification/field/grade from explicit labels; never infers
 * degrees from unrecognized text and retains all unrecognized lines for manual review.
 */
export function extractEducationBlocks(
  bodyLines: ReadonlyArray<NormalizedLine>,
): EducationExtractionResult {
  const blocks = splitBlocksByBlankLines(bodyLines);
  const candidates: EducationCandidate[] = [];
  const globalUnparsed: NormalizedLine[] = [];
  const warnings: string[] = [];

  for (const block of blocks) {
    const firstLine = block[0];
    const lastLine = block[block.length - 1];
    if (!firstLine || !lastLine) {
      continue;
    }

    let institution = '';
    let qualification = '';
    let field: string | undefined;
    let grade: string | undefined;
    let start: PartialDate | undefined;
    let end: PartialDate | undefined;
    const blockUnparsed: NormalizedLine[] = [];

    for (const line of block) {
      const instMatch = INSTITUTION_LABEL_PATTERN.exec(line.normalized);
      if (instMatch?.[1]) {
        institution = instMatch[1].trim();
        continue;
      }

      const qualMatch = QUALIFICATION_LABEL_PATTERN.exec(line.normalized);
      if (qualMatch?.[1]) {
        qualification = qualMatch[1].trim();
        continue;
      }

      const fieldMatch = FIELD_LABEL_PATTERN.exec(line.normalized);
      if (fieldMatch?.[1]) {
        field = fieldMatch[1].trim();
        continue;
      }

      const gradeMatch = GRADE_LABEL_PATTERN.exec(line.normalized);
      if (gradeMatch?.[1]) {
        grade = gradeMatch[1].trim();
        continue;
      }

      const datesMatch = DATES_LABEL_PATTERN.exec(line.normalized);
      if (datesMatch?.[1]) {
        const extracted = extractDateRangeFromText(datesMatch[1], line.lineNumber);
        if (extracted) {
          start = extracted.start;
          end = extracted.end;
          warnings.push(...extracted.warnings);
        } else {
          blockUnparsed.push(line);
          globalUnparsed.push(line);
          warnings.push(
            `Line ${line.lineNumber}: Could not parse education date; left for review.`,
          );
        }
        continue;
      }

      const standaloneDate = extractDateRangeFromText(line.normalized, line.lineNumber);
      if (standaloneDate && standaloneDate.rawMatched.trim() === line.normalized) {
        start = standaloneDate.start;
        end = standaloneDate.end;
        warnings.push(...standaloneDate.warnings);
        continue;
      }

      // Unrecognized line: never infer degree or institution
      blockUnparsed.push(line);
      globalUnparsed.push(line);
    }

    if (institution.length === 0 && qualification.length === 0 && blockUnparsed.length > 0) {
      warnings.push(
        `Lines ${firstLine.lineNumber}-${lastLine.lineNumber}: Education block had no explicit Institution/Qualification labels; left blank without degree inference.`,
      );
    }

    candidates.push({
      institution,
      qualification,
      ...(field !== undefined ? { field } : {}),
      ...(grade !== undefined ? { grade } : {}),
      ...(start !== undefined ? { start } : {}),
      ...(end !== undefined ? { end } : {}),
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
