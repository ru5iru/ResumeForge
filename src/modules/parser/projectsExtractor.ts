import { isSafeContactUrl } from '../core';
import type { ParsedBulletCandidate } from './experienceExtractor';
import type { NormalizedLine, SourceLineRange } from './normalize';
import { splitSkillTokens } from './skillsExtractor';

export interface ProjectLinkCandidate {
  readonly url: string;
  readonly lineRange: SourceLineRange;
}

export interface ProjectCandidate {
  readonly title: string;
  readonly description?: string;
  readonly technologies: ReadonlyArray<string>;
  readonly links: ReadonlyArray<ProjectLinkCandidate>;
  readonly bullets: ReadonlyArray<ParsedBulletCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly lineRange: SourceLineRange;
}

export interface ProjectsExtractionResult {
  readonly candidates: ReadonlyArray<ProjectCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

const TITLE_LABEL_PATTERN = /^(?:project|title|name)\s*:\s*(.+)$/i;
const DESCRIPTION_LABEL_PATTERN = /^(?:description|summary)\s*:\s*(.+)$/i;
const TECH_LABEL_PATTERN = /^(?:technologies|tech(?:\s+stack)?|stack|tools)\s*:\s*(.+)$/i;
const LINK_LABEL_PATTERN = /^(?:links?|urls?|repo(?:sitory)?|demo|website)\s*:\s*(.+)$/i;
const BULLET_LINE_PATTERN = /^[-*•◦▪‣]\s+(.+)$/;
const HTTP_URL_PATTERN = /\bhttps?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
const UNSAFE_SCHEME_PATTERN = /\b(?:javascript|data|file|vbscript):[^\s<>"]*/gi;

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
 * Extracts project candidates from a Projects section's body lines.
 * Only populates title/description/technologies/links from explicit labels; all unknown
 * or unlabeled lines are retained in `unparsedLines` for manual review.
 */
export function extractProjects(
  bodyLines: ReadonlyArray<NormalizedLine>,
): ProjectsExtractionResult {
  const blocks = splitBlocksByBlankLines(bodyLines);
  const candidates: ProjectCandidate[] = [];
  const globalUnparsed: NormalizedLine[] = [];
  const warnings: string[] = [];

  for (const block of blocks) {
    const firstLine = block[0];
    const lastLine = block[block.length - 1];
    if (!firstLine || !lastLine) {
      continue;
    }

    let title = '';
    let description: string | undefined;
    const technologies: string[] = [];
    const seenTech = new Set<string>();
    const links: ProjectLinkCandidate[] = [];
    const seenLinks = new Set<string>();
    const bullets: ParsedBulletCandidate[] = [];
    const blockUnparsed: NormalizedLine[] = [];

    for (const line of block) {
      const lineRange: SourceLineRange = { startLine: line.lineNumber, endLine: line.lineNumber };

      const bulletMatch = BULLET_LINE_PATTERN.exec(line.normalized);
      if (bulletMatch?.[1]) {
        bullets.push({ text: bulletMatch[1].trim(), lineRange });
        continue;
      }

      const titleMatch = TITLE_LABEL_PATTERN.exec(line.normalized);
      if (titleMatch?.[1]) {
        title = titleMatch[1].trim();
        continue;
      }

      const descMatch = DESCRIPTION_LABEL_PATTERN.exec(line.normalized);
      if (descMatch?.[1]) {
        description = descMatch[1].trim();
        continue;
      }

      const techMatch = TECH_LABEL_PATTERN.exec(line.normalized);
      if (techMatch?.[1]) {
        for (const token of splitSkillTokens(techMatch[1])) {
          if (!seenTech.has(token)) {
            seenTech.add(token);
            technologies.push(token);
          }
        }
        continue;
      }

      const linkMatch = LINK_LABEL_PATTERN.exec(line.normalized);
      if (linkMatch?.[1]) {
        const value = linkMatch[1];
        UNSAFE_SCHEME_PATTERN.lastIndex = 0;
        let unsafeMatch = UNSAFE_SCHEME_PATTERN.exec(value);
        while (unsafeMatch !== null) {
          warnings.push(
            `Line ${line.lineNumber}: Rejected unsafe project URL scheme (${unsafeMatch[0].split(':')[0] ?? 'unknown'}:).`,
          );
          unsafeMatch = UNSAFE_SCHEME_PATTERN.exec(value);
        }

        HTTP_URL_PATTERN.lastIndex = 0;
        let foundSafeUrl = false;
        let urlMatch = HTTP_URL_PATTERN.exec(value);
        while (urlMatch !== null) {
          const cleaned = urlMatch[0].replace(/[.,;:!?'"]+$/, '');
          if (isSafeContactUrl(cleaned) && !seenLinks.has(cleaned)) {
            seenLinks.add(cleaned);
            links.push({ url: cleaned, lineRange });
            foundSafeUrl = true;
          }
          urlMatch = HTTP_URL_PATTERN.exec(value);
        }

        if (!foundSafeUrl) {
          blockUnparsed.push(line);
          globalUnparsed.push(line);
        }
        continue;
      }

      // Unknown / unlabeled line retained for manual review
      blockUnparsed.push(line);
      globalUnparsed.push(line);
    }

    if (title.length === 0 && blockUnparsed.length > 0) {
      warnings.push(
        `Lines ${firstLine.lineNumber}-${lastLine.lineNumber}: Project block had no explicit Project/Title label; unknown details retained for manual review.`,
      );
    }

    candidates.push({
      title,
      ...(description !== undefined ? { description } : {}),
      technologies,
      links,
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
