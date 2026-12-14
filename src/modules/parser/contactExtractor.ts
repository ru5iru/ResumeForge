import { isSafeContactUrl, isValidContactEmail } from '../core';
import { normalizeLineText, type NormalizedLine, type SourceLineRange } from './normalize';

export interface ContactCandidate {
  readonly value: string;
  readonly lineRange: SourceLineRange;
}

export interface ContactExtractionResult {
  readonly emails: ReadonlyArray<ContactCandidate>;
  readonly phones: ReadonlyArray<ContactCandidate>;
  readonly urls: ReadonlyArray<ContactCandidate>;
  readonly locations: ReadonlyArray<ContactCandidate>;
  readonly warnings: ReadonlyArray<string>;
}

const EMAIL_TOKEN_PATTERN = /(?:mailto:)?([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;
const HTTP_URL_PATTERN = /\bhttps?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
const UNSAFE_SCHEME_PATTERN = /\b(?:javascript|data|file|vbscript):[^\s<>"]*/gi;
const EXPLICIT_LOCATION_LABEL_PATTERN = /^(?:location|city|address|based\s+in)\s*:\s*(.+)$/i;
// Matches candidate phone runs with optional leading +, digits, spaces, hyphens, en-dashes, parens, dots
const PHONE_CANDIDATE_PATTERN =
  /(?<![A-Za-z0-9/])((?:\+|\()?\d[\d\s().–-]{6,22}\d)(?![A-Za-z0-9/])/g;
const CONTACT_SEGMENT_SEPARATOR_PATTERN = /\s*[|•●▪◦]\s*/;

function splitContactSegments(line: NormalizedLine): ReadonlyArray<string> {
  const tabParts = line.raw.includes('\t')
    ? line.raw.split(/\t+/).map((part) => normalizeLineText(part))
    : [line.normalized];

  const segments: string[] = [];
  for (const part of tabParts) {
    if (part.length === 0) continue;
    for (const piece of part.split(CONTACT_SEGMENT_SEPARATOR_PATTERN)) {
      const trimmed = piece.trim();
      if (trimmed.length > 0) {
        segments.push(trimmed);
      }
    }
  }
  return segments;
}
const YEAR_RANGE_PATTERN = /^(?:19|20)\d{2}\s*[-–—]\s*(?:19|20)\d{2}$/;
const ISO_DATE_PATTERN = /^(?:19|20)\d{2}-\d{2}-\d{2}$/;

function stripTrailingUrlPunctuation(rawUrl: string): string {
  let cleaned = rawUrl;
  while (cleaned.length > 0 && /[.,;:!?'"]$/.test(cleaned)) {
    cleaned = cleaned.slice(0, -1);
  }
  while (cleaned.endsWith(')')) {
    const opens = (cleaned.match(/\(/g) ?? []).length;
    const closes = (cleaned.match(/\)/g) ?? []).length;
    if (closes > opens) {
      cleaned = cleaned.slice(0, -1);
    } else {
      break;
    }
  }
  return cleaned;
}

function countDigits(value: string): number {
  let count = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      count += 1;
    }
  }
  return count;
}

/**
 * Deterministically extracts email, phone, and safe http(s) URL candidates from normalized lines.
 * Retains all distinct candidates for review, rejects unsafe URL schemes, and performs zero
 * country-code inference or E.164 rewriting on phone numbers.
 */
export function extractContacts(lines: ReadonlyArray<NormalizedLine>): ContactExtractionResult {
  const emails: ContactCandidate[] = [];
  const phones: ContactCandidate[] = [];
  const urls: ContactCandidate[] = [];
  const locations: ContactCandidate[] = [];
  const warnings: string[] = [];

  const seenEmails = new Set<string>();
  const seenPhones = new Set<string>();
  const seenUrls = new Set<string>();
  const seenLocations = new Set<string>();

  for (const line of lines) {
    if (line.isBlank) {
      continue;
    }

    const lineRange: SourceLineRange = {
      startLine: line.lineNumber,
      endLine: line.lineNumber,
    };

    const segments = splitContactSegments(line);

    for (const segment of segments) {
      // 1. Flag and reject unsafe URL schemes explicitly
      UNSAFE_SCHEME_PATTERN.lastIndex = 0;
      let unsafeMatch = UNSAFE_SCHEME_PATTERN.exec(segment);
      while (unsafeMatch !== null) {
        warnings.push(
          `Line ${line.lineNumber}: Rejected unsafe URL scheme (${unsafeMatch[0].split(':')[0] ?? 'unknown'}:).`,
        );
        unsafeMatch = UNSAFE_SCHEME_PATTERN.exec(segment);
      }

      // 2. Extract safe http(s) URLs
      HTTP_URL_PATTERN.lastIndex = 0;
      let urlMatch = HTTP_URL_PATTERN.exec(segment);
      while (urlMatch !== null) {
        const cleaned = stripTrailingUrlPunctuation(urlMatch[0]);
        if (isSafeContactUrl(cleaned) && !seenUrls.has(cleaned)) {
          seenUrls.add(cleaned);
          urls.push({ value: cleaned, lineRange });
        }
        urlMatch = HTTP_URL_PATTERN.exec(segment);
      }

      // 3. Extract emails
      EMAIL_TOKEN_PATTERN.lastIndex = 0;
      let emailMatch = EMAIL_TOKEN_PATTERN.exec(segment);
      while (emailMatch !== null) {
        const candidate = emailMatch[1]?.trim() ?? '';
        const lower = candidate.toLowerCase();
        if (candidate.length > 0 && !seenEmails.has(lower) && isValidContactEmail(candidate)) {
          seenEmails.add(lower);
          emails.push({ value: candidate, lineRange });
        }
        emailMatch = EMAIL_TOKEN_PATTERN.exec(segment);
      }

      // 4. Extract phone candidates verbatim (no country inference, skip URLs and date ranges)
      const segmentWithoutUrls = segment.replace(HTTP_URL_PATTERN, ' ');
      PHONE_CANDIDATE_PATTERN.lastIndex = 0;
      let phoneMatch = PHONE_CANDIDATE_PATTERN.exec(segmentWithoutUrls);
      while (phoneMatch !== null) {
        const rawPhone = phoneMatch[1]?.trim() ?? '';
        const digitCount = countDigits(rawPhone);
        if (
          digitCount >= 7 &&
          digitCount <= 15 &&
          !YEAR_RANGE_PATTERN.test(rawPhone) &&
          !ISO_DATE_PATTERN.test(rawPhone) &&
          !seenPhones.has(rawPhone)
        ) {
          seenPhones.add(rawPhone);
          phones.push({ value: rawPhone, lineRange });
        }
        phoneMatch = PHONE_CANDIDATE_PATTERN.exec(segmentWithoutUrls);
      }

      // 5. Extract explicitly labeled location lines (never guess unlabeled text)
      const locationMatch = EXPLICIT_LOCATION_LABEL_PATTERN.exec(segment);
      if (locationMatch?.[1]) {
        const candidateLocation = locationMatch[1].trim();
        const lowerLocation = candidateLocation.toLowerCase();
        if (
          candidateLocation.length > 0 &&
          candidateLocation.length <= 160 &&
          !seenLocations.has(lowerLocation)
        ) {
          seenLocations.add(lowerLocation);
          locations.push({ value: candidateLocation, lineRange });
        }
      }
    }
  }

  if (emails.length > 1) {
    warnings.push(`Found ${emails.length} email candidates; all candidates retained for review.`);
  }
  if (phones.length > 1) {
    warnings.push(
      `Found ${phones.length} phone candidates; all candidates retained verbatim without country inference.`,
    );
  }
  if (locations.length > 1) {
    warnings.push(
      `Found ${locations.length} location candidates; all candidates retained for review.`,
    );
  }

  return {
    emails,
    phones,
    urls,
    locations,
    warnings,
  };
}
