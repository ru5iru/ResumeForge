import type { NormalizedLine, SourceLineRange } from './normalize';

export interface SkillGroupCandidate {
  readonly label: string;
  readonly items: ReadonlyArray<string>;
  readonly lineRange: SourceLineRange;
}

export interface SkillsExtractionResult {
  readonly groups: ReadonlyArray<SkillGroupCandidate>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

const BULLET_PREFIX_PATTERN = /^[-*•◦▪‣]\s+/;
const CATEGORY_LINE_PATTERN = /^([^:]{1,60}):\s*(.+)$/;

/**
 * Splits a skill list strictly on explicit list delimiters (`,`, `;`, `|`, `•`, `·`)
 * outside parentheses. Never splits on `+`, `#`, `.`, `&`, `/`, or `-`, preserving
 * tokens like `C++`, `C#`, `.NET`, `R&D`, `Node.js`, and `CI/CD` verbatim.
 */
export function splitSkillTokens(rawList: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let parenDepth = 0;

  for (let i = 0; i < rawList.length; i += 1) {
    const ch = rawList[i] ?? '';
    if (ch === '(') {
      parenDepth += 1;
      current += ch;
      continue;
    }
    if (ch === ')' && parenDepth > 0) {
      parenDepth -= 1;
      current += ch;
      continue;
    }

    if (parenDepth === 0 && (ch === ',' || ch === ';' || ch === '|' || ch === '•' || ch === '·')) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        tokens.push(trimmed);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  const finalTrimmed = current.trim();
  if (finalTrimmed.length > 0) {
    tokens.push(finalTrimmed);
  }

  // Deduplicate exact matches within the same line while preserving order
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    if (!seen.has(token)) {
      seen.add(token);
      unique.push(token);
    }
  }
  return unique;
}

/**
 * Deterministically extracts categorized and delimited skill groups from a Skills section.
 * Never invents skills or category names; preserves special-character skills verbatim.
 */
export function extractSkills(bodyLines: ReadonlyArray<NormalizedLine>): SkillsExtractionResult {
  const groups: SkillGroupCandidate[] = [];
  const unparsedLines: NormalizedLine[] = [];
  const warnings: string[] = [];

  for (const line of bodyLines) {
    if (line.isBlank) {
      continue;
    }

    const lineRange: SourceLineRange = { startLine: line.lineNumber, endLine: line.lineNumber };
    const withoutBullet = line.normalized.replace(BULLET_PREFIX_PATTERN, '').trim();
    const categoryMatch = CATEGORY_LINE_PATTERN.exec(withoutBullet);

    if (categoryMatch?.[1] && categoryMatch[2]) {
      const label = categoryMatch[1].trim();
      const items = splitSkillTokens(categoryMatch[2]);
      if (items.length === 0) {
        unparsedLines.push(line);
        warnings.push(`Line ${line.lineNumber}: Skill category "${label}" had no skill items.`);
        continue;
      }
      groups.push({ label, items, lineRange });
      continue;
    }

    const items = splitSkillTokens(withoutBullet);
    if (items.length === 0) {
      unparsedLines.push(line);
      continue;
    }

    groups.push({
      label: '',
      items,
      lineRange,
    });
  }

  return {
    groups,
    unparsedLines,
    warnings,
  };
}
