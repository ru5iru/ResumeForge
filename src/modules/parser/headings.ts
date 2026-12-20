import type { StandardSectionKey } from '../core';
import {
  BULLET_PREFIX_PATTERN,
  type NormalizedDocument,
  type NormalizedLine,
  type SourceLineRange,
} from './normalize';

export type HeadingClassification =
  | {
      readonly kind: 'known';
      readonly sectionKey: StandardSectionKey;
      readonly headingText: string;
    }
  | {
      readonly kind: 'unknown';
      readonly sectionKey: null;
      readonly headingText: string;
    };

export interface DetectedSection {
  readonly kind: 'known' | 'unknown';
  readonly sectionKey: StandardSectionKey | null;
  readonly headingText: string;
  readonly headingLine: NormalizedLine;
  readonly bodyLines: ReadonlyArray<NormalizedLine>;
  readonly lineRange: SourceLineRange;
}

export interface SectionSegmentationResult {
  readonly headerLines: ReadonlyArray<NormalizedLine>;
  readonly sections: ReadonlyArray<DetectedSection>;
}

const HEADING_ALIASES: Readonly<Record<string, StandardSectionKey>> = {
  summary: 'summary',
  'professional summary': 'summary',
  'executive summary': 'summary',
  profile: 'summary',
  about: 'summary',
  'about me': 'summary',
  objective: 'summary',
  'career objective': 'summary',

  experience: 'experience',
  'work experience': 'experience',
  'professional experience': 'experience',
  employment: 'experience',
  'employment history': 'experience',
  'work history': 'experience',
  'career history': 'experience',
  'relevant experience': 'experience',

  education: 'education',
  'academic background': 'education',
  academics: 'education',
  qualifications: 'education',
  'education & training': 'education',
  'education and training': 'education',

  skills: 'skills',
  'technical skills': 'skills',
  'core competencies': 'skills',
  competencies: 'skills',
  technologies: 'skills',
  'tools & technologies': 'skills',
  'tools and technologies': 'skills',
  'skills & technologies': 'skills',
  'key skills': 'skills',

  projects: 'projects',
  'selected projects': 'projects',
  'personal projects': 'projects',
  'key projects': 'projects',
  'open source': 'projects',
  'open-source projects': 'projects',

  certifications: 'certifications',
  'licenses & certifications': 'certifications',
  'licenses and certifications': 'certifications',
  certificates: 'certifications',
  credentials: 'certifications',

  volunteer: 'volunteer',
  volunteering: 'volunteer',
  'volunteer experience': 'volunteer',
  'volunteering & leadership': 'volunteer',
  'volunteering and leadership': 'volunteer',
  'volunteer & leadership': 'volunteer',
  'community leadership': 'volunteer',
  leadership: 'volunteer',
  'community service': 'volunteer',

  achievements: 'achievements',
  awards: 'achievements',
  honors: 'achievements',
  'honors & awards': 'achievements',
  'honors and awards': 'achievements',
  accomplishments: 'achievements',

  languages: 'languages',
  'spoken languages': 'languages',

  publications: 'publications',
  papers: 'publications',
  'selected publications': 'publications',
  'research & publications': 'publications',
  'research and publications': 'publications',
};

const MARKDOWN_HEADING_PATTERN = /^#{1,3}\s+(.+?)\s*#*$/;
const DECORATED_HEADING_PATTERN = /^[-=*_]{2,}\s*(.+?)\s*[-=*_]{2,}$/;
const ALL_CAPS_HEADING_PATTERN = /^[A-Z][A-Z0-9 &/-]{2,50}:?$/;
const COLON_HEADING_PATTERN = /^[A-Z][A-Za-z0-9 &/-]{2,50}:$/;
const ALL_CAPS_NAME_WORD_PATTERN = /^[\p{Lu}][\p{Lu}'-]*\.?$/u;

function looksLikeAllCapsNameHeader(normalizedLine: string): boolean {
  if (normalizedLine.length < 3 || normalizedLine.length > 60) {
    return false;
  }
  if (
    normalizedLine.endsWith(':') ||
    MARKDOWN_HEADING_PATTERN.test(normalizedLine) ||
    DECORATED_HEADING_PATTERN.test(normalizedLine)
  ) {
    return false;
  }
  const words = normalizedLine.split(/\s+/);
  if (words.length < 2 || words.length > 4) {
    return false;
  }
  return words.every((word) => ALL_CAPS_NAME_WORD_PATTERN.test(word));
}

function stripHeadingDecoration(line: string): { cleaned: string; isMarkdown: boolean } {
  const mdMatch = MARKDOWN_HEADING_PATTERN.exec(line);
  if (mdMatch?.[1]) {
    return { cleaned: mdMatch[1].replace(/:$/, '').trim(), isMarkdown: true };
  }
  const decMatch = DECORATED_HEADING_PATTERN.exec(line);
  if (decMatch?.[1]) {
    return { cleaned: decMatch[1].replace(/:$/, '').trim(), isMarkdown: false };
  }
  return { cleaned: line.replace(/:$/, '').trim(), isMarkdown: false };
}

function looksLikeUnknownHeading(
  normalizedLine: string,
  cleaned: string,
  isMarkdown: boolean,
): boolean {
  if (cleaned.length < 3 || cleaned.length > 60) {
    return false;
  }
  if (BULLET_PREFIX_PATTERN.test(normalizedLine)) {
    return false;
  }
  if (normalizedLine.includes('@') || /https?:\/\//i.test(normalizedLine)) {
    return false;
  }
  // Reject "Key: Value" labeled lines (colon followed by text)
  if (/:.+\S/.test(normalizedLine)) {
    return false;
  }
  const wordCount = cleaned.split(' ').filter(Boolean).length;
  if (wordCount === 0 || wordCount > 6) {
    return false;
  }
  if (cleaned.endsWith('.')) {
    return false;
  }

  if (isMarkdown) {
    return true;
  }
  if (ALL_CAPS_HEADING_PATTERN.test(normalizedLine) && /[A-Z]{3}/.test(cleaned)) {
    return true;
  }
  if (COLON_HEADING_PATTERN.test(normalizedLine)) {
    return true;
  }
  return false;
}

/**
 * Classifies a single normalized line as a known standard section heading,
 * an explicit unknown heading (retained for custom-section review), or null (body text).
 */
export function classifyHeadingLine(normalizedLine: string): HeadingClassification | null {
  if (normalizedLine.length === 0) {
    return null;
  }
  if (BULLET_PREFIX_PATTERN.test(normalizedLine)) {
    return null;
  }
  // Never treat "Key: Value" as a heading
  if (/:.+\S/.test(normalizedLine)) {
    return null;
  }

  const { cleaned, isMarkdown } = stripHeadingDecoration(normalizedLine);
  const aliasKey = cleaned.toLowerCase();
  const known = HEADING_ALIASES[aliasKey];
  if (known) {
    return {
      kind: 'known',
      sectionKey: known,
      headingText: cleaned,
    };
  }

  if (looksLikeUnknownHeading(normalizedLine, cleaned, isMarkdown)) {
    return {
      kind: 'unknown',
      sectionKey: null,
      headingText: cleaned,
    };
  }

  return null;
}

/**
 * Segments a normalized document into header lines (before the first heading)
 * and ordered detected sections (both known and retained unknown headings).
 */
export function detectSections(doc: NormalizedDocument): SectionSegmentationResult {
  const headerLines: NormalizedLine[] = [];
  const sections: DetectedSection[] = [];

  let activeSection: {
    kind: 'known' | 'unknown';
    sectionKey: StandardSectionKey | null;
    headingText: string;
    headingLine: NormalizedLine;
    bodyLines: NormalizedLine[];
  } | null = null;

  function flushActiveSection(): void {
    if (!activeSection) {
      return;
    }
    const lastLine =
      activeSection.bodyLines.length > 0
        ? activeSection.bodyLines[activeSection.bodyLines.length - 1]
        : activeSection.headingLine;

    sections.push({
      kind: activeSection.kind,
      sectionKey: activeSection.sectionKey,
      headingText: activeSection.headingText,
      headingLine: activeSection.headingLine,
      bodyLines: activeSection.bodyLines,
      lineRange: {
        startLine: activeSection.headingLine.lineNumber,
        endLine: lastLine ? lastLine.lineNumber : activeSection.headingLine.lineNumber,
      },
    });
    activeSection = null;
  }

  for (const line of doc.lines) {
    const classification = classifyHeadingLine(line.normalized);
    const isLeadingAllCapsName =
      classification?.kind === 'unknown' &&
      sections.length === 0 &&
      activeSection === null &&
      headerLines.every((headerLine) => headerLine.isBlank) &&
      looksLikeAllCapsNameHeader(line.normalized);

    if (classification && !isLeadingAllCapsName) {
      flushActiveSection();
      activeSection = {
        kind: classification.kind,
        sectionKey: classification.sectionKey,
        headingText: classification.headingText,
        headingLine: line,
        bodyLines: [],
      };
    } else if (activeSection) {
      activeSection.bodyLines.push(line);
    } else {
      headerLines.push(line);
    }
  }

  flushActiveSection();

  return {
    headerLines,
    sections,
  };
}
