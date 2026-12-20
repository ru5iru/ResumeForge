import type { PartialDate } from '../core';
import { extractDateRangeFromText } from './dateExtractor';
import type { EducationCandidate } from './educationExtractor';
import type { ExperienceCandidate } from './experienceExtractor';
import type { CertificationCandidate } from './extrasExtractor';
import { normalizeLineText, type NormalizedLine, type SourceLineRange } from './normalize';
import type { ProjectCandidate } from './projectsExtractor';

export interface SuggestedName {
  readonly value: string;
  readonly lineRange: SourceLineRange;
  readonly ambiguous: true;
}

export interface SuggestedExperienceFields {
  readonly role: string;
  readonly company: string;
  readonly start?: PartialDate;
  readonly end?: PartialDate;
  readonly current?: boolean;
  readonly ambiguous: true;
}

export interface SuggestedEducationFields {
  readonly qualification: string;
  readonly institution: string;
  readonly start?: PartialDate;
  readonly end?: PartialDate;
  readonly ambiguous: true;
}

export interface SuggestedProjectFields {
  readonly title: string;
  readonly description?: string;
  readonly ambiguous: true;
}

export interface SuggestedCertificationFields {
  readonly name: string;
  readonly issuer?: string;
  readonly issued?: PartialDate;
  readonly ambiguous: true;
}

const CONTACT_OR_NOISE_PATTERN = /@|https?:\/\/|www\.|\d|:|\|/;
const NAME_WORD_PATTERN = /^[\p{L}][\p{L}'’-]*\.?$/u;

/**
 * Deterministically suggests an unlabeled full name from the first clean
 * non-blank header line containing 2–4 alphabetic name words (no digits,
 * emails, URLs, colons, or pipes). Always marked `ambiguous: true`.
 */
export function suggestUnlabeledName(
  headerLines: ReadonlyArray<NormalizedLine>,
): SuggestedName | null {
  for (const line of headerLines) {
    if (line.isBlank) continue;
    const trimmed = line.normalized.trim();
    if (trimmed.length < 3 || trimmed.length > 60) continue;
    if (CONTACT_OR_NOISE_PATTERN.test(trimmed)) continue;

    const words = trimmed.split(/\s+/);
    if (words.length < 2 || words.length > 4) continue;
    if (!words.every((word) => NAME_WORD_PATTERN.test(word))) continue;

    return {
      value: trimmed,
      lineRange: { startLine: line.lineNumber, endLine: line.lineNumber },
      ambiguous: true,
    };
  }
  return null;
}

const JOB_TITLE_PATTERN =
  /\b(engineer|developer|programmer|manager|lead|director|designer|analyst|consultant|architect|intern|trainee|officer|specialist|administrator|coordinator|assistant|associate|scientist|researcher|founder|president|head|executive|supervisor|technician|teacher|lecturer|accountant|nurse|writer|editor)\b/i;
const ORGANISATION_PATTERN =
  /\b(inc|incorporated|ltd|limited|llc|llp|plc|gmbh|corp|corporation|company|pvt|pty|group|holdings|technologies|labs|solutions|university|bank|agency|studios?)\b/i;

/**
 * Orders two header parts as role then company. "Role, Company" is assumed unless the
 * words say otherwise: only the second reads as a job title, or only the first reads
 * as an organisation.
 */
function orderRoleAndCompany(first: string, second: string): { role: string; company: string } {
  const firstIsTitle = JOB_TITLE_PATTERN.test(first);
  const reversed =
    !firstIsTitle &&
    (JOB_TITLE_PATTERN.test(second) ||
      (ORGANISATION_PATTERN.test(first) && !ORGANISATION_PATTERN.test(second)));
  return reversed ? { role: second, company: first } : { role: first, company: second };
}

function stripTrailingParenthesizedDate(
  text: string,
  lineNumber: number,
): {
  readonly baseText: string;
  readonly start?: PartialDate;
  readonly end?: PartialDate;
  readonly current?: boolean;
} {
  const parenMatch = /^(.+?)\s*\(([^()]{4,40})\)\s*$/.exec(text);
  if (parenMatch?.[1] && parenMatch[2]) {
    const parsed = extractDateRangeFromText(parenMatch[2], lineNumber);
    if (parsed) {
      return {
        baseText: parenMatch[1].trim(),
        ...(parsed.start ? { start: parsed.start } : {}),
        ...(parsed.end ? { end: parsed.end } : {}),
        current: parsed.current,
      };
    }
  }
  return { baseText: text };
}

/**
 * Deterministically suggests Role, Company, and optional dates from common
 * unlabeled experience header lines:
 * - "Title | Company | dates", "Title | Company | Location | dates", or "Title | Company"
 * - "Title at Company" / "Title @ Company" (with optional trailing parenthesized dates)
 * - "Title, Company" or "Title, Company, dates"
 * - "Title — Company" / "Company – Title" (with optional trailing parenthesized dates)
 * Separated columns may also be written company first.
 * Always marked `ambiguous: true`; never invents facts.
 */
export function suggestUnlabeledExperience(
  candidate: ExperienceCandidate,
): SuggestedExperienceFields | null {
  if (candidate.company.length > 0 || candidate.role.length > 0) {
    return null;
  }

  for (const line of candidate.unparsedLines) {
    const text = line.normalized.trim();
    if (text.length === 0 || text.length > 160) continue;

    // Pattern 1: "Title | Company", "Title | Company | dates", "Title | Company | Location | dates", or tab-separated columns
    if (text.includes('|') || line.raw.includes('\t')) {
      const parts = (
        text.includes('|')
          ? text.split('|').map((p) => p.trim())
          : line.raw.split(/\t+/).map((p) => normalizeLineText(p))
      ).filter((p) => p.length > 0);
      if (parts.length >= 2 && parts.length <= 4 && parts[0] && parts[1]) {
        const lastPart = parts.length >= 3 ? parts[parts.length - 1] : undefined;
        const parsedDate = lastPart ? extractDateRangeFromText(lastPart, line.lineNumber) : null;
        if (parts.length <= 3 || parsedDate) {
          return {
            ...orderRoleAndCompany(parts[0], parts[1]),
            ...(parsedDate?.start ? { start: parsedDate.start } : {}),
            ...(parsedDate?.end ? { end: parsedDate.end } : {}),
            ...(parsedDate ? { current: parsedDate.current } : {}),
            ambiguous: true,
          };
        }
      }
    }

    const stripped = stripTrailingParenthesizedDate(text, line.lineNumber);
    const dateFields = {
      ...(stripped.start ? { start: stripped.start } : {}),
      ...(stripped.end ? { end: stripped.end } : {}),
      ...(stripped.current !== undefined ? { current: stripped.current } : {}),
    };

    // Pattern 2: "Title at Company" or "Title @ Company" (with optional parenthesized dates)
    const atMatch = /^(.+?)\s+(?:at|@)\s+(.+)$/i.exec(stripped.baseText);
    if (atMatch?.[1] && atMatch[2]) {
      const role = atMatch[1].trim();
      const company = atMatch[2].trim();
      if (role.length > 0 && company.length > 0 && role.length <= 80 && company.length <= 80) {
        return { role, company, ...dateFields, ambiguous: true };
      }
    }

    // Pattern 3: "Title — Company" or "Company – Title" (em-dash / en-dash separator)
    const dashParts = stripped.baseText
      .split(/\s+[—–]\s+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    if (dashParts.length === 2 && dashParts[0] && dashParts[1]) {
      if (dashParts[0].length <= 80 && dashParts[1].length <= 80) {
        return {
          ...orderRoleAndCompany(dashParts[0], dashParts[1]),
          ...dateFields,
          ambiguous: true,
        };
      }
    }

    // Pattern 4: "Title, Company" or "Title, Company, dates"
    if (stripped.baseText.includes(',')) {
      const parts = stripped.baseText
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length === 2 && parts[0] && parts[1]) {
        if (parts[0].length <= 80 && parts[1].length <= 80) {
          return { ...orderRoleAndCompany(parts[0], parts[1]), ...dateFields, ambiguous: true };
        }
      }
      if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
        const parsedDate = extractDateRangeFromText(parts[2], line.lineNumber);
        if (parsedDate && parts[0].length <= 80 && parts[1].length <= 80) {
          return {
            ...orderRoleAndCompany(parts[0], parts[1]),
            ...(parsedDate.start ? { start: parsedDate.start } : {}),
            ...(parsedDate.end ? { end: parsedDate.end } : {}),
            current: parsedDate.current,
            ambiguous: true,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Deterministically suggests Qualification, Institution, and optional years from
 * common unlabeled education lines:
 * - "Degree | University | years" or "Degree | University"
 * - "Degree, University, years" or "Degree, University"
 * Always marked `ambiguous: true`.
 */
export function suggestUnlabeledEducation(
  candidate: EducationCandidate,
): SuggestedEducationFields | null {
  if (candidate.institution.length > 0 || candidate.qualification.length > 0) {
    return null;
  }

  for (const line of candidate.unparsedLines) {
    const text = line.normalized.trim();
    if (text.length === 0 || text.length > 180) continue;

    const parts = line.raw.includes('\t')
      ? line.raw
          .split(/\t+/)
          .map((p) => normalizeLineText(p))
          .filter((p) => p.length > 0)
      : (() => {
          const delimiter = text.includes('|') ? '|' : text.includes(',') ? ',' : null;
          if (!delimiter) return [];
          return text
            .split(delimiter)
            .map((p) => p.trim())
            .filter((p) => p.length > 0);
        })();
    if (parts.length >= 2 && parts.length <= 3 && parts[0] && parts[1]) {
      const third = parts[2];
      const parsedDate = third ? extractDateRangeFromText(third, line.lineNumber) : null;
      return {
        qualification: parts[0],
        institution: parts[1],
        ...(parsedDate?.start ? { start: parsedDate.start } : {}),
        ...(parsedDate?.end ? { end: parsedDate.end } : {}),
        ambiguous: true,
      };
    }
  }

  return null;
}

/**
 * Deterministically suggests a Project title (and optional short description)
 * from the first non-URL unlabeled project line. Always marked `ambiguous: true`.
 */
export function suggestUnlabeledProject(
  candidate: ProjectCandidate,
): SuggestedProjectFields | null {
  if (candidate.title.length > 0) {
    return null;
  }

  for (const line of candidate.unparsedLines) {
    const text = line.normalized.trim();
    if (text.length === 0 || text.length > 120 || /^https?:\/\//i.test(text)) {
      continue;
    }

    const splitMatch = /^([^|–—-]+?)\s*(?:\||–|—|-)\s+(.+)$/.exec(text);
    if (splitMatch?.[1] && splitMatch[2]) {
      return {
        title: splitMatch[1].trim(),
        description: splitMatch[2].trim(),
        ambiguous: true,
      };
    }

    return {
      title: text,
      ambiguous: true,
    };
  }

  return null;
}

/**
 * Deterministically suggests Certification name, issuer, and optional year from
 * common unlabeled certification lines ("Cert | Issuer | 2025", "Cert, Issuer",
 * or "Cert - Issuer"). Always marked `ambiguous: true`.
 */
export function suggestUnlabeledCertification(
  candidate: CertificationCandidate,
): SuggestedCertificationFields | null {
  if (candidate.name.length > 0) {
    return null;
  }

  for (const line of candidate.unparsedLines) {
    const text = line.normalized.trim();
    if (text.length === 0 || text.length > 160 || /^https?:\/\//i.test(text)) {
      continue;
    }

    const delimiter = text.includes('|')
      ? '|'
      : text.includes(',')
        ? ','
        : /\s+[-–—]\s+/.test(text)
          ? ' - '
          : null;

    if (delimiter) {
      const parts = (delimiter === ' - ' ? text.split(/\s+[-–—]\s+/) : text.split(delimiter))
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (parts.length >= 2 && parts.length <= 3 && parts[0]) {
        const issuer = parts[1];
        const third = parts[2];
        const parsedDate = third ? extractDateRangeFromText(third, line.lineNumber) : null;
        return {
          name: parts[0],
          ...(issuer ? { issuer } : {}),
          ...(parsedDate?.start ? { issued: parsedDate.start } : {}),
          ambiguous: true,
        };
      }
    }

    return {
      name: text,
      ambiguous: true,
    };
  }

  return null;
}
